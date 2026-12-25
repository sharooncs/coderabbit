package app.housemove3

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The app as a person taps through it, with a camera that takes drawings. Pictures go to app/build/screens. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi", application = android.app.Application::class)
class WalkTest {
    @get:Rule val tmp = TemporaryFolder()
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private lateinit var store: Store
    private var shots = 0
    private val folder = File("build/screens").apply { mkdirs() }

    private val camera = object : Viewfinder {
        @Composable override fun Show(modifier: Modifier, ready: (Snap?) -> Unit) {
            LaunchedEffect(Unit) { ready { done -> done(drawing(++shots)) } }
            Box(modifier.background(androidx.compose.ui.graphics.Color(0xFF8A6A45)))
        }
    }
    private fun drawing(k: Int): File = File(tmp.newFolder(), "d.jpg").also { f ->
        val b = Bitmap.createBitmap(1200, 900, Bitmap.Config.ARGB_8888); val c = Canvas(b); val p = Paint(Paint.ANTI_ALIAS_FLAG)
        c.drawColor(Color.rgb(196, 152, 104)); p.color = Color.rgb(120, 80, 45); c.drawRect(170f, 130f, 1030f, 770f, p)
        val r = java.util.Random(k * 7919L)
        repeat(7) { p.color = Color.HSVToColor(floatArrayOf(r.nextFloat() * 360, .65f, .85f)); val x = 230f + r.nextInt(600); val y = 190f + r.nextInt(420); if (it % 2 == 0) c.drawCircle(x + 70, y + 60, 84f, p) else c.drawRoundRect(x, y, x + 190, y + 140, 24f, 24f, p) }
        f.outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 90, it) }
    }

    @Before fun start() { store = Store(tmp.newFolder()) }
    private fun open() = rule.setContent { Signs { FamilyLife(Family(store), kotlinx.coroutines.flow.emptyFlow(), "https://family.example") { App(store, camera, { "Cup, Tableware" }) } } }
    private fun tap(words: String) { rule.onAllNodesWithText(words)[0].performClick(); rule.waitForIdle() }
    private fun press(words: String) { rule.onNodeWithContentDescription(words).performClick(); rule.waitForIdle() }
    private fun see(words: String) = rule.waitUntil(5_000) { rule.onAllNodesWithText(words, substring = true).fetchSemanticsNodes().isNotEmpty() }
    /** Waits out the bar with Undo, which lies over the bottom of the screen for a few seconds. */
    private fun calm() { store.note?.let { store.hush(it.id) }; rule.waitForIdle() }
    private fun shot(name: String) { rule.waitForIdle(); File(folder, "$name.png").outputStream().use { rule.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) } }

    private fun fill(count: Int, at: (Int) -> At = { At.OLD }) {
        val names = List(5) { Photos.take(store) { drawing(it + 1).inputStream() }!! }
        val words = listOf("kettle, mugs, tea", "winter coats", "school books, atlas", "drill, screws", "towels, hair dryer", "", "framed photos", "phone chargers, cables")
        store.quietly { m ->
            var x = m.copy(started = true)
            for (r in listOf("Kitchen", "Living room", "Bedroom", "Bathroom", "Kids’ room", "Study", "Garage")) x = x.withRoom(r)
            val to = x.rooms.map { it.id } + listOf("car", "store")
            x.copy(things = (1..count).map { n -> Thing(n, if (n == 5) "ask" else if (n == 9) "sell" else to[(n * 5) % to.size], if (n == 5 || n == 9) At.OLD else at(n), words[n % words.size], "Cup", listOf(names[n % 5])) })
        }
    }

    @Test fun aFirstBoxFromRoomsToFound() {
        open()
        see("Which rooms does the new home have?"); shot("01-rooms-first")
        tap("Kitchen"); tap("Bedroom"); tap("Living room"); shot("02-rooms-picked")
        tap("Start packing"); see("How it works"); shot("03-pack-empty")
        press("Photograph the next box, number 1"); see("Box 1"); shot("04-camera")
        press("Take the photo"); see("Where does it go?")
        rule.onNodeWithContentDescription("What is in it").performTextInput("kettle and mugs"); shot("05-place")
        tap("Kitchen"); see("1 goes to Kitchen"); shot("06-packed")
        rule.waitUntil(5_000) { store.move.get(1)?.seen == "Cup, Tableware" }
        assertEquals(listOf(Thing(1, "r1", words = "kettle and mugs", seen = "Cup, Tableware", photos = store.move.get(1)!!.photos)), store.move.things.map { it.copy(id = "") })
        tap("Undo"); see("1 photo is waiting for a room"); assertTrue(store.move.things.isEmpty())
        tap("1 photo is waiting for a room"); see("Where does it go?"); tap("Not sure"); see("1 is waiting for an answer: where does it go?")
        tap("1 is waiting for an answer: where does it go?"); see("Where should this go?"); shot("07-ask")
        tap("Bedroom"); see("Photograph the next box"); assertEquals("r2", store.move.get(1)!!.to)
    }

    @Test fun aNumberAlreadyOnTheBoxIsUsed() {
        fill(4); open()
        press("Photograph the next box, number 5"); press("Take the photo"); see("Where does it go?")
        rule.onNodeWithText("It has another number").performScrollTo().performClick()
        val field = rule.onNodeWithContentDescription("Number on the box")
        field.performScrollTo().performTextInput("3"); see("3 is taken")
        tap("Study"); assertEquals(4, store.move.things.size)
        field.performTextInput("7"); see("Write this on"); shot("08-own-number")
        rule.onNodeWithText("Study").performScrollTo().performClick(); rule.waitForIdle()
        assertTrue(store.move.things.size == 5 && store.move.next() > 5)
    }

    @Test fun aRoomAddedWhilePlacingKeepsTheWords() {
        fill(4); open()
        press("Photograph the next box, number 5"); press("Take the photo"); see("Where does it go?")
        rule.onNodeWithContentDescription("What is in it").performTextInput("tent and stove")
        rule.onNodeWithText("Another room").performScrollTo().performClick(); rule.waitForIdle()
        rule.onNodeWithContentDescription("Name of the room").performScrollTo().performTextInput("Shed"); shot("09-add-room")
        rule.onNodeWithText("Add").performScrollTo().performClick(); rule.waitForIdle()
        rule.onNodeWithText("Shed").performScrollTo().performClick(); rule.waitForIdle()
        assertEquals("Shed" to "tent and stove", store.move.get(5)!!.let { store.move.name(it.to) to it.words })
    }

    @Test fun movingDayFromTheOldDoorToTheNew() {
        fill(23); open()
        shot("10-pack"); press("Photograph the next box, number 24"); press("Close")
        tap("Move"); see("left to"); shot("11-load")
        press("1, " + store.move.name(store.move.get(1)!!.to)); see("1 is on the van"); assertEquals(At.VAN, store.move.get(1)!!.at)
        tap("Undo"); assertEquals(At.OLD, store.move.get(1)!!.at)
        store.quietly { m -> m.copy(things = m.things.map { if (it.n > 4 && !it.stays && !it.undecided) it.copy(at = At.VAN) else it }) }
        rule.waitForIdle(); shot("12-load-few")
        for (t in store.move.moving().filter { it.at == At.OLD }) rule.onNode(hasContentDescription("Load. ${t.n}, ", substring = true)).performClick()
        rule.waitForIdle(); see("2 things are still in the house"); shot("13-loaded")
        press("9, Sell, still here"); see("Where is it now?"); calm(); tap("Gone"); press("Close"); calm()
        see("One thing is still in the house"); press("5, Not sure, still here"); see("Where is it now?")
        rule.onNodeWithText("Bin").performScrollTo().performClick(); rule.waitForIdle(); calm()
        rule.onNodeWithText("Gone").performScrollTo().performClick(); press("Close"); calm()
        see("Nothing left behind"); shot("13b-nothing-left")
        calm(); rule.onNode(hasScrollToNodeAction()).performTouchInput { swipeUp() }; rule.waitForIdle(); shot("13c-last-look"); rule.onNodeWithText("Keys are handed over").performClick(); rule.waitForIdle(); assertEquals(setOf("Keys are handed over"), store.move.checks)
        rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Off the van")); tap("Off the van"); see("still on"); shot("14-unload")
        press("2, " + store.move.name(store.move.get(2)!!.to)); see("Tap for the next one"); shot("15-sign")
        tap("Tap for the next one"); assertEquals(At.NEW, store.move.get(2)!!.at)
        store.quietly { m -> m.copy(things = m.things.map { if (it.at == At.VAN) it.copy(at = At.NEW) else it }) }
        rule.waitForIdle(); see("Everything is in"); shot("16-all-in")
    }

    @Test fun findingAndOpeningABox() {
        fill(23) { if (it % 3 == 0) At.OPEN else At.NEW }; open()
        tap("Find"); see("Where is it?"); shot("20-find")
        rule.onNodeWithContentDescription("What are you looking for").performTextInput("charger"); see("phone chargers, cables"); shot("21-found")
        rule.onAllNodesWithText("phone chargers, cables")[0].performClick(); see("Where is it now?"); shot("22-thing")
        tap("Opened"); assertEquals(At.OPEN, store.move.get(7)!!.at)
        calm(); rule.onNodeWithText("Remove 7").performScrollTo().performClick(); rule.waitForIdle()
        assertTrue(store.move.get(7) == null); tap("Undo"); assertTrue(store.move.get(7) != null)
        press("Clear"); rule.onNodeWithContentDescription("What are you looking for").performTextInput("submarine"); see("No box mentions that"); shot("23-none")
        rule.onNodeWithContentDescription("What are you looking for").assertIsDisplayed()
    }

    @Test fun moreAndTheRoomsLater() {
        fill(23); open()
        press("More"); see("List for the movers"); shot("30-more")
        tap("Open a saved copy"); see("will be replaced"); shot("31-replace"); tap("Keep this one")
        tap("Rooms of the new home"); see("Add another"); shot("32-rooms-later")
        press("Remove Kitchen"); see("Without the room"); tap("Remove"); assertTrue(store.move.rooms.none { it.name == "Kitchen" })
        press("Rename Study"); rule.onNode(hasContentDescription("New name for Study")).performTextInput("My "); tap("Save")
        assertTrue(store.move.rooms.any { it.name.contains("My") && it.name.contains("Study") })
        tap("Done"); see("Photograph the next box")
    }

    @Test @Config(qualifiers = "w320dp-h568dp-night-xhdpi", fontScale = 1.5f) fun aSmallPhoneAtNightWithLargeText() {
        fill(23); open(); shot("40-small-pack"); tap("Move"); shot("41-small-load"); tap("Find"); shot("42-small-find")
        rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasContentDescription("7, Storage")); rule.onNodeWithContentDescription("7, Storage").performClick(); see("Where is it now?"); shot("43-small-thing"); press("Close")
        tap("Pack"); press("Photograph the next box, number 24"); press("Take the photo"); see("Where does it go?"); shot("44-small-place"); press("Close")
        press("More"); shot("45-small-more")
    }

    @Test @Config(qualifiers = "w411dp-h891dp-night-xxhdpi") fun atNight() { fill(23); open(); shot("50-night-pack"); tap("Move"); shot("51-night-load") }
}
