package app.housemove3

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.core.content.res.ResourcesCompat
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** The app itself on a real Android: its camera, what it reads in photos, its files and its paper. */
@RunWith(AndroidJUnit4::class)
class DeviceTest {
    @get:Rule(order = 0) val may: GrantPermissionRule = GrantPermissionRule.grant(android.Manifest.permission.CAMERA)
    @get:Rule(order = 1) val rule = createAndroidComposeRule<MainActivity>()
    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext
    private val store get() = (context.applicationContext as HouseMove).store
    private fun see(words: String, ms: Long = 20_000) = rule.waitUntil(ms) { rule.onAllNodesWithText(words, substring = true).fetchSemanticsNodes().isNotEmpty() }

    private fun picture(words: String) = ByteArrayOutputStream().also { out ->
        val b = Bitmap.createBitmap(1400, 900, Bitmap.Config.ARGB_8888); val c = Canvas(b); c.drawColor(Color.WHITE)
        c.drawText(words, 90f, 480f, Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 130f; color = Color.BLACK; isFakeBoldText = true })
        b.compress(Bitmap.CompressFormat.JPEG, 92, out)
    }.toByteArray()

    @Test fun aBoxFromTheCameraToTheVanAndBackAfterARestart() {
        rule.runOnUiThread { store.quietly { Move() } }
        see("Which rooms does the new home have?")
        rule.onNodeWithText("Kitchen").performClick(); rule.onNodeWithText("Start packing").performClick()
        rule.onNodeWithContentDescription("Photograph the next box, number 1").performClick()
        // The camera takes a moment to start; the button does nothing until it has.
        rule.waitUntil(60_000) {
            if (store.move.waiting.isEmpty()) runCatching { rule.onNodeWithContentDescription("Take the photo").performClick() }
            Thread.sleep(700)
            store.move.waiting.isNotEmpty()
        }
        see("Where does it go?")
        rule.onNodeWithContentDescription("What is in it").performTextInput("kettle")
        rule.onNodeWithText("Kitchen").performScrollTo().performClick()
        see("1 goes to Kitchen")
        val photo = store.photo(store.move.get(1)!!.photos.single())
        assertTrue(photo.length() > 1000)
        rule.waitUntil(60_000) { store.move.get(1)?.seen != null } // the phone has read it, whatever it saw
        rule.onNodeWithText("Move").performClick()
        rule.onNodeWithContentDescription("Load. 1, Kitchen. kettle").performClick(); see("Nothing left behind")
        rule.activityRule.scenario.recreate()
        see("Nothing left behind")
        store.settle()
        val again = Store(context.filesDir)
        assertEquals(At.VAN, again.move.get(1)!!.at); assertEquals("kettle", again.move.get(1)!!.words)
    }

    @Test fun theWordsOnABoxAreReadWithNoInternet() = runBlocking {
        val s = Store(File(context.cacheDir, "eyes-${System.nanoTime()}").apply { mkdirs() })
        val name = Photos.take(s) { ByteArrayInputStream(picture("CHRISTMAS LIGHTS")) }!!
        val seen = PhoneEyes.look(s.photo(name))
        assertTrue("read: $seen", plain(seen).contains("christmas") && plain(seen).contains("lights"))
        // The parts that would report its use to Google are not in the app.
        val services = context.packageManager.getPackageInfo(context.packageName, android.content.pm.PackageManager.GET_SERVICES).services.orEmpty().map { it.name }
        assertTrue("$services", services.none { it.contains("datatransport") })
        val asked = context.packageManager.getPackageInfo(context.packageName, android.content.pm.PackageManager.GET_PERMISSIONS).requestedPermissions.orEmpty().toList()
        assertTrue("asks for $asked", asked.none { it.contains("LOCATION") || it.contains("RECORD_AUDIO") || it.contains("STORAGE") || it.contains("AD_ID") })
    }

    /** Another phone, in the same process, joins the move this one shares, through the service on the computer. */
    @Test fun twoPhonesPackTogether() {
        val url = InstrumentationRegistry.getArguments().getString("familyUrl").orEmpty()
        org.junit.Assume.assumeTrue("no service to test against", url.isNotEmpty())
        val family = (context.applicationContext as HouseMove).family
        val name = Photos.take(store) { ByteArrayInputStream(picture("BOX")) }!!
        rule.runOnUiThread { store.quietly { m -> m.copy(rooms = emptyList(), things = emptyList()).withRoom("Kitchen").let { it.copy(started = true, things = listOf(Thing(1, it.rooms[0].id, words = "kettle", photos = listOf(name)))) } } }
        fun <T> main(what: suspend () -> T): T = runBlocking(kotlinx.coroutines.Dispatchers.Main) { what() }
        if (family.on) main { family.leave(true) }
        main { family.start(url, "Ana") }
        val his = Store(File(context.cacheDir, "ben-${System.nanoTime()}").apply { mkdirs() }); val ben = main { Family(his) }
        main { ben.join(family.link!!, "Ben") }
        rule.waitUntil(30_000) { main { ben.round() }; his.move.things.singleOrNull()?.photos?.singleOrNull()?.let { his.small(it).exists() } == true }
        // What he packs shows on this phone's screen by itself.
        main { his.change("packed") { m -> m.copy(things = m.things + Thing(m.next(), m.rooms[0].id, words = "his books")) }; ben.round() }
        val n = his.move.things.single { it.words == "his books" }.n
        rule.waitUntil(40_000) { rule.onAllNodes(androidx.compose.ui.test.hasContentDescription("$n, Kitchen. his books")).fetchSemanticsNodes().isNotEmpty() }
        rule.waitUntil(40_000) { family.waiting == 0 }
        main { family.leave(true) }
        assertEquals(2, store.move.things.size)
    }

    @Test fun theListsAreRealPagesWithEverythingOnThem() {
        val s = Store(File(context.cacheDir, "paper-${System.nanoTime()}").apply { mkdirs() })
        val photo = Photos.take(s) { ByteArrayInputStream(picture("BOX")) }!!
        val move = Move().withRoom("Kitchen").withRoom("A room with quite a long name").let { m ->
            m.copy(things = (1..60).map { n -> Thing(n, listOf("r1", "r2", "car", "sell")[n % 4], words = "some words ".repeat(n), photos = listOf(photo)) })
        }
        val heavy = ResourcesCompat.getFont(context, R.font.condensed_bold); val body = ResourcesCompat.getFont(context, R.font.plain_medium)
        assertNotNull(heavy); assertNotNull(body)
        for ((movers, pages) in listOf(true to 2, false to 8)) {
            val f = File(context.cacheDir, "out/test-$movers.pdf"); Paper(s, heavy!!, body!!).write(move, movers, f)
            PdfRenderer(ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)).use { r ->
                assertEquals(pages, r.pageCount)
                r.openPage(0).use { p ->
                    val b = Bitmap.createBitmap(p.width * 2, p.height * 2, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
                    p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                    val yellow = (0 until b.width step 7).any { x -> (0 until b.height step 7).any { y -> b.getPixel(x, y).let { Color.red(it) > 240 && Color.green(it) in 180..215 && Color.blue(it) < 70 } } }
                    assertTrue("the kitchen's colour is on the page", yellow)
                    context.getExternalFilesDir(null)?.let { d -> File(d, "paper-$movers.png").outputStream().use { o -> b.compress(Bitmap.CompressFormat.PNG, 100, o) } }
                }
            }
        }
    }
}
