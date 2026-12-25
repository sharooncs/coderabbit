package app.housemove3

import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Several phones and the real service (family/worker.js), at FAMILY_URL. Skipped where none is running. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = android.app.Application::class)
class FamilyTest {
    @get:Rule val tmp = TemporaryFolder()
    private val url = System.getenv("FAMILY_URL").orEmpty()
    @Before fun service() = assumeTrue("no service to test against", url.isNotEmpty())

    /** A phone. [clock] is how wrong its clock is. */
    private inner class Phone(val dir: File = tmp.newFolder(), clock: Long = 0) {
        var store = Store(dir); private val time = { System.currentTimeMillis() + clock }
        var family = Family(store, time)
        val move get() = store.move
        fun pack(to: String, words: String = "", photo: String? = null) = store.change("packed") { m ->
            if (photo != null) { store.photo(photo).writeBytes(photo.repeat(9000).encodeToByteArray()); store.small(photo).writeBytes(photo.repeat(90).encodeToByteArray()) }
            m.copy(things = m.things + Thing(m.next(), to, words = words, photos = listOfNotNull(photo)))
        }
        fun restart() { store.settle(); store = Store(dir); family = Family(store, time) }
        fun sync() = runBlocking { assertTrue(family.round()) }
    }
    private fun home(p: Phone) { for (r in listOf("Kitchen", "Bedroom")) p.store.change(null) { it.withRoom(r) }; p.store.quietly { it.copy(started = true) } }
    private fun started() = Phone().also { home(it); it.pack("r1", "kettle", "pa"); it.pack("r2", "coats"); runBlocking { it.family.start(url, "Ana") }; it.sync() }
    private fun joined(a: Phone, name: String = "Ben", p: Phone = Phone()) = p.also { runBlocking { it.family.join(a.family.link!!, name) }; it.sync() }
    private fun same(vararg p: Phone) { for (q in p.drop(1)) { assertEquals(p[0].move.things, q.move.things); assertEquals(p[0].move.rooms, q.move.rooms); assertEquals(p[0].move.checks, q.move.checks) } }

    @Test fun aSecondPhoneGetsEverythingAndBothGoOn() {
        val a = started(); val b = joined(a); a.sync()
        same(a, b); assertEquals(listOf("kettle", "coats"), b.move.things.map { it.words })
        assertArrayEquals(a.store.small("pa").readBytes(), b.store.small("pa").readBytes())
        assertFalse(b.store.photo("pa").exists())
        b.store.wanted!!("pa"); b.sync(); assertArrayEquals(a.store.photo("pa").readBytes(), b.store.photo("pa").readBytes())
        // Both pack at once: no number twice.
        repeat(9) { a.pack("r1", "a$it"); b.pack("r2", "b$it"); if (it % 4 == 0) { a.sync(); b.sync() } }
        a.sync(); b.sync(); a.sync()
        same(a, b); assertEquals(20, a.move.things.map { it.n }.toSet().size); assertTrue(a.move.things.all { it.was == null })
        assertEquals(setOf("Ana", "Ben"), b.family.members.map { it.name }.toSet()); assertEquals("Ben", b.family.members.first { it.here }.name)
        assertEquals(0, a.family.waiting)
    }

    @Test fun withNoSignalBothKeepWhatTheyDid() {
        val a = started(); val b = joined(a, p = Phone(clock = -3_600_000)) // its clock is an hour slow
        // Neither hears of the other: one loads the box, the other says what is in it.
        a.store.change("load") { m -> m.edit(1) { it.copy(at = At.VAN) } }
        b.store.change("words") { m -> m.edit(1) { it.copy(words = "kettle, tea, sugar") } }
        a.store.change(null) { it.withRoom("Hall") }; b.store.change(null) { it.withRoom("Study") }
        b.restart(); a.restart() // and both are stopped
        repeat(12) { b.pack("r1", "far $it") } // more than the numbers it had been given
        a.sync(); b.sync(); a.sync(); b.sync()
        same(a, b); val t = a.move.get(1)!!
        assertEquals(At.VAN to "kettle, tea, sugar", t.at to t.words)
        assertEquals(4, a.move.rooms.size); assertEquals(4, a.move.rooms.map { it.color }.toSet().size)
        assertEquals(14, a.move.things.map { it.n }.toSet().size); assertTrue(a.move.things.any { it.n > 1000 })
    }

    @Test fun theSameNumberWrittenTwiceIsPutRight() {
        val a = started(); val b = joined(a)
        for (p in listOf(a, b)) p.store.change("own number") { m -> m.copy(things = m.things + Thing(77, "r1", words = "from ${p.family.members.first { it.here }.name}")) }
        repeat(3) { a.sync(); b.sync() }
        same(a, b); val two = a.move.things.filter { it.words.startsWith("from") }
        // Whoever wrote it first keeps it.
        assertEquals(listOf(null), two.filter { it.n == 77 }.map { it.was }); assertEquals(listOf(77), two.filter { it.n != 77 }.map { it.was })
    }

    @Test fun boxesAlreadyOnThePhoneComeAlong() {
        val a = started(); val b = Phone()
        for (r in listOf("Garage", "kitchen", "Loft")) b.store.change(null) { it.withRoom(r) }
        b.pack("r2", "my pans", "pb"); b.pack("r1", "my drill"); b.store.change("own") { it.copy(things = it.things + Thing(50, "sell", words = "my desk")) }
        joined(a, p = b); a.sync(); b.sync()
        same(a, b); assertEquals(listOf("Kitchen", "Bedroom", "Garage"), a.move.rooms.map { it.name })
        val pans = a.move.things.single { it.words == "my pans" }
        assertEquals("Kitchen", a.move.name(pans.to)); assertEquals(1, pans.was); assertTrue(a.store.small("pb").exists())
        assertEquals("Garage", a.move.name(a.move.things.single { it.words == "my drill" }.to)); assertEquals(50 to null, a.move.things.single { it.words == "my desk" }.let { it.n to it.was })
    }

    @Test fun undoLeavesWhatTheOthersDid() {
        val a = started(); val b = joined(a)
        a.store.change("load") { m -> m.edit(2) { it.copy(at = At.VAN) } }
        b.pack("r1", "from Ben"); b.sync(); a.sync()
        a.store.undo(); a.sync(); b.sync()
        same(a, b); assertEquals(At.OLD, b.move.get(2)!!.at); assertEquals(3, b.move.things.size)
        b.store.change("gone") { m -> m.copy(things = m.things.filter { it.n != 1 }) }; b.sync(); a.sync(); assertEquals(2, a.move.things.size)
        b.store.undo(); b.sync(); a.sync(); same(a, b); assertEquals("kettle", a.move.get(1)!!.words)
    }

    @Test fun stoppingForEverybodyKeepsTheBoxesAndClosesTheLink() {
        val a = started(); val b = joined(a); val link = a.family.link!!
        runBlocking { a.family.leave(forAll = true) }
        assertFalse(a.family.on || a.move.shared); assertEquals(2, a.move.things.size)
        b.pack("r1", "after"); runBlocking { b.family.round() }
        assertEquals(Reach.LOST, b.family.reach); assertEquals(3, b.move.things.size)
        val c = Phone(); val refused = runCatching { runBlocking { c.family.join(link, "Cy") } }.exceptionOrNull()
        assertEquals(404, (refused as Refused).code); assertFalse(c.family.on)
        a.restart(); assertFalse(a.family.on); assertEquals(3, a.move.next())
    }

    @Test fun theServiceSeesNothingOfTheMove() {
        val a = started(); a.pack("r1", "passports and gold"); a.sync()
        val lock = Lock(a.family.link!!.secret)
        fun get(path: String, body: String? = null) = (URL("$url/v1/${lock.id}$path").openConnection() as HttpURLConnection).run {
            setRequestProperty("Authorization", "Bearer ${lock.auth}")
            if (body != null) { requestMethod = "POST"; doOutput = true; outputStream.use { it.write(body.encodeToByteArray()) } }
            inputStream.readBytes()
        }
        val all = MoveJson.decodeFromString<SyncAnswer>(get("/sync", "{\"since\":0}").decodeToString())
        assertEquals(6, all.records.size) // two rooms, three boxes, one phone
        val seen = all.records.joinToString { it.k + Lock.unb64(it.b).toString(Charsets.ISO_8859_1) } + get("/photo/${lock.alias("photo large pa")}").toString(Charsets.ISO_8859_1)
        for (w in listOf("passports", "kettle", "Kitchen", "Ana", "papapa", lock.secret)) assertFalse(w, seen.contains(w))
        assertNotNull(lock.open("photo large pa", get("/photo/${lock.alias("photo large pa")}")))
    }

    @Test fun aBigMoveArrivesWhole() {
        val a = Phone(); home(a); a.store.change(null) { m -> m.copy(things = (1..520).map { Thing(it, "r1", words = "box $it") }) }
        runBlocking { a.family.start(url, "Ana") }; a.sync(); val b = joined(a); same(a, b); assertEquals(520, b.move.things.size)
    }
}
