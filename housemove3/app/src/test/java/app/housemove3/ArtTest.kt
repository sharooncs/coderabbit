package app.housemove3

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import java.io.File
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Sheets of the drawings, to look at: app/build/screens/art-*.png. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w900dp-h1200dp-xhdpi", application = android.app.Application::class)
class ArtTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private fun sheet(name: String, content: @Composable () -> Unit) {
        rule.setContent(content); rule.waitForIdle()
        File("build/screens").mkdirs()
        File("build/screens/art-$name.png").outputStream().use { rule.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun posters() = sheet("posters") {
        val names = listOf("Kitchen", "Living room", "Bedroom", "Bathroom", "Kids’ room", "Hall", "Study", "Garage", "Dining room", "Laundry", "Balcony", "Loft", "Storeroom", "Anything")
        Column(Modifier.background(Color.White)) { names.chunked(3).forEachIndexed { r, three -> Row { three.forEachIndexed { i, n -> Canvas(Modifier.padding(5.dp).size(288.dp, 187.dp)) { poster(n, tintOf(r * 3 + i).back) } } } } }
    }

    @Test fun boxes() = sheet("boxes") {
        val card = Card(false)
        Column(Modifier.background(Color.White).padding(10.dp)) {
            Row { for (f in listOf(0f, .2f, .4f, .6f, .8f, 1f)) Canvas(Modifier.padding(6.dp).size(135.dp)) {
                val all = Rect(Offset.Zero, size); val o = Rect(size.width * .15f, size.height * .15f, size.width * .85f, size.height * .75f)
                drawRect(Color(0xFF6FA3B5), o.topLeft, o.size); depth(o); flaps(all, o, card, f)
            } }
            Row { for ((i, n) in listOf(1, 23, 456, 7890).withIndex()) Canvas(Modifier.padding(10.dp).size(130.dp)) { shutBox(Rect(Offset.Zero, size), card, n, if (i == 3) null else tintOf(i)) } }
            Row { for (d in 0..9) Canvas(Modifier.size(80.dp, 110.dp)) { marks(d, Offset(size.width / 2, size.height / 2), size.height * .8f, Color.Black) } }
            Row { for (p in listOf(.2f, .5f, .8f, 1f)) Canvas(Modifier.padding(6.dp).size(190.dp, 90.dp)) { marks(24, Offset(size.width / 2, size.height / 2), size.height * .8f, Color.Black, p) } }
            Row { for ((i, p) in listOf(.3f, .7f, 1f, 1f).withIndex()) Canvas(Modifier.padding(8.dp).size(190.dp, 56.dp)) { tape(Rect(Offset.Zero, size), tintOf(i).back, p) } }
            Canvas(Modifier.size(850.dp, 60.dp).background(card.face)) { cartonPrint(20f, 10f, size.height * .8f, card.print) }
            Canvas(Modifier.padding(10.dp).size(200.dp, 70.dp)) { ring(Color.Black, 9f) }
            Row { for (n in listOf(23, 7)) Canvas(Modifier.padding(6.dp).size(58.dp)) { shutBox(Rect(Offset.Zero, size), card, n, tintOf(n)) } }
        }
    }

    private fun store() = Store(File("build/art-${System.nanoTime()}").apply { mkdirs(); deleteOnExit() }).also { s -> s.change(null) { m -> listOf("Kitchen", "Living room", "Bedroom", "Bathroom", "Kids’ room", "Study").fold(m) { a, n -> a.withRoom(n) } } }

    /** The box as it is shut: what a second of film looks like. */
    @Test fun sealing() { val s = store(); sheet("sealing") {
        Signs { androidx.compose.foundation.layout.FlowRow(Modifier.background(Color.White)) { for (p in listOf(0f, .12f, .24f, .36f, .56f, .78f, .84f, 1f)) androidx.compose.foundation.layout.Box(Modifier.padding(4.dp).size(290.dp, 372.dp)) { BigBox(s, emptyList(), 27, tintOf(0), p) { Head("Write this on\ntwo sides") } } } }
    } }

    @Test fun doors() = sheet("doors") {
        Signs { androidx.compose.foundation.layout.FlowRow { for ((i, n) in listOf("Kitchen", "Living room", "Bedroom", "Kids’ room", "Dining room", "Balcony").withIndex()) androidx.compose.foundation.layout.Box(Modifier.padding(4.dp).size(288.dp, 588.dp)) { DoorScene(listOf(7, 23, 104, 15, 8, 61)[i], n, tintOf(i)) } } }
    }

    @Test fun van() { val s = store(); val rooms = s.move.rooms
        fun load(k: Int) = s.move.copy(things = (1..k).map { Thing(it, rooms[(it * 5) % 6].id, At.VAN) })
        sheet("van") { Signs { androidx.compose.foundation.layout.FlowRow(Modifier.background(Color.White)) {
            for ((k, room, away) in listOf(Triple(3, 8, false), Triple(26, 40, false), Triple(110, 120, false), Triple(8, 8, true))) VanScene(load(k), load(k).things, room, away, Modifier.padding(4.dp).size(430.dp, 230.dp))
            HomeScene(s.move, Modifier.padding(4.dp).size(430.dp, 230.dp))
        } } }
    }

    /** The icon as a round and as a square launcher cuts it (the middle 72 of its 108). */
    @Test fun icon() = sheet("icon") {
        androidx.compose.foundation.layout.Row(Modifier.background(Color(0xFF3B4A5A)).padding(30.dp)) { for (round in listOf(50, 24)) androidx.compose.foundation.layout.Box(Modifier.padding(20.dp).size(216.dp).clip(androidx.compose.foundation.shape.RoundedCornerShape(round))) {
            for (d in listOf(R.drawable.icon_back, R.drawable.icon_front)) androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(d), null, Modifier.requiredSize(324.dp).align(androidx.compose.ui.Alignment.Center))
        } }
    }
}
