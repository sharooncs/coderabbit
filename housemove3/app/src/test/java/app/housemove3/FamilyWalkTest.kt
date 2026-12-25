package app.housemove3

import android.graphics.Bitmap
import android.graphics.Color
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import com.google.zxing.BinaryBitmap
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.io.File
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Sharing as a person taps through it, with another phone at the other end and the real service between them. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi", application = android.app.Application::class)
class FamilyWalkTest {
    @get:Rule val tmp = TemporaryFolder()
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private val url = System.getenv("FAMILY_URL").orEmpty()
    private lateinit var store: Store
    private lateinit var family: Family
    private var link by mutableStateOf<Link?>(null)
    private val folder = File("build/screens").apply { mkdirs() }
    private val none = object : Viewfinder { @Composable override fun Show(modifier: Modifier, ready: (Snap?) -> Unit) {} }

    @Before fun service() { assumeTrue("no service to test against", url.isNotEmpty()); store = Store(tmp.newFolder()); family = Family(store) }
    private fun open() {
        val nudged = MutableSharedFlow<Unit>(extraBufferCapacity = 8); family.poke = { nudged.tryEmit(Unit) }
        rule.setContent { Signs { FamilyLife(family, nudged, url) { App(store, none, { "" }, link) { link = null } } } }
    }
    private fun tap(words: String) { rule.onAllNodesWithText(words)[0].performClick(); rule.waitForIdle() }
    private fun press(words: String) { rule.onNodeWithContentDescription(words).performClick(); rule.waitForIdle() }
    private fun see(words: String) = rule.waitUntil(20_000) { rule.onAllNodesWithText(words, substring = true).fetchSemanticsNodes().isNotEmpty() }
    private fun shot(name: String): Bitmap { rule.waitForIdle(); val b = rule.onRoot().captureToImage().asAndroidBitmap(); File(folder, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }; return b }
    private fun picture(s: Store, c: Int) = Photos.take(s) { val o = java.io.ByteArrayOutputStream(); Bitmap.createBitmap(800, 600, Bitmap.Config.ARGB_8888).apply { eraseColor(c) }.compress(Bitmap.CompressFormat.JPEG, 90, o); o.toByteArray().inputStream() }!!

    @Test fun sharingTheMoveAndPackingTogether() {
        store.quietly { m -> m.withRoom("Kitchen").withRoom("Bedroom").withRoom("Living room").copy(started = true) }
        store.quietly { m -> m.copy(things = (1..4).map { Thing(it, "r${it % 3 + 1}", words = "box $it", photos = listOf(picture(store, Color.rgb(200, 60 * it, 60)))) }) }
        open(); press("Family"); see("Pack together"); shot("60-family-off")
        rule.onNodeWithContentDescription("Your name").performScrollTo().performTextInput("Ana")
        rule.onNodeWithText("Make the family link").performScrollTo().performClick(); see("Scan to join this move")
        val b = shot("61-family-link")
        val px = IntArray(b.width * b.height).also { b.getPixels(it, 0, b.width, 0, 0, b.width, b.height) }
        val read = QRCodeReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(b.width, b.height, px))), mapOf(com.google.zxing.DecodeHintType.TRY_HARDER to true)).text
        assertEquals(family.link.toString(), read)
        // Ben opens the link on his phone.
        val his = Store(tmp.newFolder()); val ben = Family(his)
        runBlocking { ben.join(Link.read(read, "", local = true)!!, "Ben"); ben.round() }
        assertEquals(4, his.move.things.size)
        see("Ben"); see("Everyone is up to date"); rule.onNodeWithText("Everyone is up to date.").performScrollTo(); shot("62-family-phones"); press("Close")
        rule.onNodeWithContentDescription("Family, up to date").assertExists()
        // He packs, and it shows here without a tap.
        his.change("packed") { m -> m.copy(things = m.things + Thing(m.next(), "r1", words = "his books", photos = listOf(picture(his, Color.BLUE)))) }
        runBlocking { ben.round() }
        val n = his.move.things.single { it.words == "his books" }.n
        rule.waitUntil(20_000) { rule.onAllNodesWithContentDescription("$n, Kitchen. his books").fetchSemanticsNodes().isNotEmpty() }
        rule.waitUntil(20_000) { store.small(store.move.get(n)!!.photos[0]).exists() }; shot("63-from-ben")
        // Both write 50 on a box.
        his.change("own") { m -> m.copy(things = m.things + Thing(50, "r2", words = "his lamp")) }; runBlocking { ben.round() }
        store.change("own") { m -> if (m.get(50) == null) m.copy(things = m.things + Thing(50, "r3", words = "her lamp")) else m.copy(things = m.things + Thing(50, "r3", words = "her lamp", id = "late")) }
        see("1 box needs another number written on it"); tap("1 box needs another number written on it"); see("Two boxes were numbered 50"); shot("64-rewrite")
        val new = store.move.things.single { it.words == "her lamp" }.n
        rule.onNodeWithText("Done, it says $new now").performScrollTo().performClick(); rule.waitForIdle()
        rule.waitUntil(20_000) { family.waiting == 0 }; runBlocking { ben.round() }
        assertEquals(null, his.move.get(new)!!.was); assertEquals("his lamp", his.move.get(50)!!.words)
        // And it ends for everybody.
        press("Family, up to date"); see("Stop sharing"); rule.onNodeWithText("Stop sharing").performScrollTo().performClick(); see("Stop sharing?"); shot("65-stop")
        rule.onNodeWithText("Stop for everyone").performScrollTo().performClick(); see("Pack together")
        assertTrue(!family.on && store.move.things.size == 7)
    }

    @Test fun openingALinkOnANewPhone() {
        val hers = Store(tmp.newFolder()); val ana = Family(hers)
        hers.quietly { m -> m.withRoom("Kitchen").withRoom("Kids’ room").let { it.copy(started = true, things = (1..12).map { n -> Thing(n, "r${n % 2 + 1}", words = "box $n") }) } }
        runBlocking { ana.start(url, "Ana"); ana.round() }
        open(); see("Joining someone’s move?"); shot("66-first-start")
        link = ana.link; see("Join this move?"); shot("67-join")
        rule.onNodeWithContentDescription("Your name").performScrollTo().performTextInput("Ben")
        rule.onNodeWithText("Join").performScrollTo().performClick(); see("You’re in. 12 boxes so far."); see("Photograph the next box"); shot("68-joined")
        assertEquals(12, store.move.things.size); assertTrue(store.move.next() > 12)
        link = ana.link; see("This phone is in another move"); tap("Back to my move"); see("Photograph the next box")
        runBlocking { ana.leave(true) }
        store.change("x") { it.edit(1) { t -> t.copy(at = At.VAN) } }; rule.waitUntil(20_000) { family.reach == Reach.LOST }
        press("Family, not up to date"); see("Somebody stopped sharing this move"); assertEquals(12, store.move.things.size)
    }
}
