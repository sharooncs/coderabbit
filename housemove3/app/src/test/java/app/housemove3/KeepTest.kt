package app.housemove3

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** What is kept on the phone: saves, photos and copies. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = android.app.Application::class)
class KeepTest {
    @get:Rule val tmp = TemporaryFolder()
    private fun jpeg(w: Int = 2400, h: Int = 1800, turn: Int = 0, dir: File = tmp.newFolder()): File = File(dir, "in.jpg").also { f ->
        val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.rgb(200, 60, 30)) }
        f.outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        if (turn != 0) ExifInterface(f).apply { setAttribute(ExifInterface.TAG_ORIENTATION, "$turn"); saveAttributes() }
    }
    private fun size(f: File) = BitmapFactory.Options().apply { inJustDecodeBounds = true; BitmapFactory.decodeFile(f.path, this) }.let { it.outWidth to it.outHeight }

    @Test fun everythingIsThereAfterTheAppIsStopped() {
        val dir = tmp.newFolder()
        val s = Store(dir)
        s.change(null) { it.withRoom("Kitchen") }
        val photo = Photos.take(s) { jpeg().inputStream() }!!
        s.change("saved") { it.copy(things = listOf(Thing(1, it.rooms[0].id, words = "kettle", photos = listOf(photo)))) }
        s.settle()
        val again = Store(dir)
        assertEquals(s.move, again.move)
        assertTrue(again.photo(photo).exists() && again.small(photo).exists())
        assertFalse(s.cannotSave)
    }

    @Test fun aSaveCutShortFallsBackToTheOneBefore() {
        val dir = tmp.newFolder()
        val s = Store(dir)
        s.change(null) { it.withRoom("Kitchen") }; s.settle()
        s.change(null) { it.withRoom("Bedroom") }; s.settle()
        File(dir, "move.json").writeText("{\"rooms\":[{\"id\"")
        assertEquals(listOf("Kitchen"), Store(dir).move.rooms.map { it.name })
        File(dir, "move.json").delete()
        assertEquals(listOf("Kitchen"), Store(dir).move.rooms.map { it.name })
    }

    @Test fun aListNobodyCanReadIsKeptAsideWithItsPhotos() {
        val dir = tmp.newFolder()
        Store(dir).settle()
        File(dir, "move.json").writeText("nonsense"); File(dir, "photos/a.jpg").writeText("x")
        val s = Store(dir)
        assertEquals(Move(), s.move)
        assertNotNull(s.note)
        assertTrue(File(dir, "photos/a.jpg").exists())
        assertTrue(dir.list()!!.any { it.startsWith("move.unreadable") })
    }

    @Test fun undoBringsBackTheLastThingAndKeepsWhatThePhoneRead() {
        val s = Store(tmp.newFolder())
        s.change(null) { it.copy(things = listOf(Thing(1, "ask", photos = listOf("p")))) }
        s.change("1 removed") { it.copy(things = it.things.map { t -> t.copy(at = At.VAN) }) }
        s.quietly { m -> m.edit(1) { it.copy(seen = "Cup") } }
        s.undo()
        assertEquals(At.OLD, s.move.get(1)!!.at); assertEquals("Cup", s.move.get(1)!!.seen); assertNull(s.note)
        s.undo() // nothing more to undo
        assertEquals(1, s.move.things.size)
    }

    @Test fun photosAreKeptUprightAndNoLargerThanNeeded() {
        val s = Store(tmp.newFolder())
        val flat = Photos.take(s) { jpeg(4000, 3000).inputStream() }!!
        assertEquals(1600 to 1200, size(s.photo(flat))); assertEquals(420 to 315, size(s.small(flat)))
        val onItsSide = Photos.take(s) { jpeg(2400, 1800, ExifInterface.ORIENTATION_ROTATE_90).inputStream() }!!
        assertEquals(1200 to 1600, size(s.photo(onItsSide)))
        assertNull(Photos.take(s) { ByteArrayInputStream("not a picture".toByteArray()) })
        assertNull(Photos.take(s) { null })
    }

    @Test fun aCopyBringsEverythingToAnotherPhone() {
        val s = Store(tmp.newFolder())
        val photo = Photos.take(s) { jpeg().inputStream() }!!
        s.change(null) { it.withRoom("Kitchen").copy(started = true, things = listOf(Thing(5, "r1", At.VAN, "pans", "Pan", listOf(photo)))) }
        val out = ByteArrayOutputStream(); Copies.write(s, s.move, out)
        val other = Store(tmp.newFolder())
        val got = Copies.read(other, ByteArrayInputStream(out.toByteArray()))
        assertEquals(s.move, got)
        assertEquals(s.photo(photo).length(), other.photo(photo).length())
        assertTrue(other.small(photo).exists())
        assertNull(Copies.read(other, ByteArrayInputStream("something else".toByteArray())))
        assertNull(Copies.read(other, ByteArrayInputStream(out.toByteArray().copyOf(300))))
    }

    @Test fun onlyPhotosNothingPointsToAreClearedAway() {
        val dir = tmp.newFolder(); val s = Store(dir)
        val (kept, waits, loose) = List(3) { Photos.take(s) { jpeg(600, 400).inputStream() }!! }
        s.change(null) { it.copy(things = listOf(Thing(1, "ask", photos = listOf(kept))), waiting = listOf(waits)) }; s.settle()
        val again = Store(dir)
        assertTrue(again.photo(kept).exists() && again.photo(waits).exists())
        assertFalse(again.photo(loose).exists() || again.small(loose).exists())
    }
}
