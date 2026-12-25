package app.housemove3

import java.util.Random
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The rules of sharing, without a network. */
class SharedTest {
    private val move = Move().withRoom("Kitchen").withRoom("Bedroom").let {
        it.copy(things = listOf(Thing(1, "r1", At.VAN, "kettle", "Cup", listOf("a", "b"), "one"), Thing(2, "ask", id = "two", was = 9)), checks = setOf("Keys are handed over"), started = true, copied = 5)
    }

    @Test fun takenApartAndPutTogetherItIsTheSame() = assertEquals(move, move.taking(move.flat()))

    @Test fun undoTakesBackOnlyWhatWasDoneHere() {
        val then = move.edit(1) { it.copy(at = At.NEW) }
        // Meanwhile somebody else wrote words on it, and packed another box.
        val now = then.edit(1) { it.copy(words = "kettle and tea") }.let { it.copy(things = it.things + Thing(3, "r2", id = "three")) }
        val back = revert(now, then, move)
        assertEquals(listOf(At.VAN, At.OLD, At.OLD), back.things.map { it.at }); assertEquals("kettle and tea", back.get(1)!!.words); assertEquals(3, back.things.size)
        // Somebody else has moved the same box on since: that stays.
        assertEquals(At.OPEN, revert(then.edit(1) { it.copy(at = At.OPEN) }, then, move).get(1)!!.at)
        // A box that was put away comes back whole; one that was added goes, and its photo waits again.
        assertEquals(move, revert(move.copy(things = move.things.drop(1)), move.copy(things = move.things.drop(1)), move))
        val waits = move.copy(waiting = listOf("p")); val placed = waits.copy(things = waits.things + Thing(3, "r1", photos = listOf("p"), id = "x"), waiting = emptyList())
        assertEquals(waits, revert(placed, placed, waits))
    }

    @Test fun whateverTheOrderAllPhonesEndTheSame() {
        for (seed in 1L..60L) {
            val random = Random(seed)
            val tags = listOf("aa", "bb", "cc"); val books = tags.map { Book() }; val moves = tags.map { move }.toMutableList()
            books[0].write(emptyMap(), move.flat(), "aa", 1).also { ks -> for (b in books.drop(1)) for (k in ks) b.merge(k, books[0].cells.getValue(k)) }
            repeat(40) { step ->
                val i = random.nextInt(3); val was = moves[i]
                if (random.nextInt(3) == 0) { val from = books[random.nextInt(3)]; for ((k, c) in from.cells) books[i].merge(k, c); moves[i] = was.taking(books[i].flat()); return@repeat }
                val t = was.things.randomOrNull(kotlin.random.Random(random.nextLong()))
                val now = when (random.nextInt(6)) {
                    0 -> was.copy(things = was.things + Thing(100 + step, "r1", id = "s$seed-$step"))
                    1 -> if (t == null) was else was.copy(things = was.things - t)
                    2 -> if (t == null) was else was.copy(things = was.things.map { if (it.id == t.id) it.copy(at = At.entries[random.nextInt(5)]) else it })
                    3 -> if (t == null) was else was.copy(things = was.things.map { if (it.id == t.id) it.copy(photos = it.photos + "p$step", words = "w$step") else it })
                    4 -> was.withRoom("Room $step")
                    else -> was.copy(checks = if (random.nextBoolean()) was.checks + "l${random.nextInt(3)}" else emptySet())
                }
                // The phones' clocks do not agree.
                books[i].write(was.flat(), now.flat(), tags[i], 1000L + step + i * random.nextInt(50)); moves[i] = now
                assertEquals(now.taking(books[i].flat()).things.map { it.id }.toSet(), now.things.map { it.id }.toSet())
            }
            repeat(2) { for (a in books) for (b in books) for ((k, c) in b.cells) a.merge(k, c) }
            assertEquals("seed $seed", books[0].flat(), books[1].flat()); assertEquals("seed $seed", books[1].flat(), books[2].flat())
        }
    }

    @Test fun aRoomTakenAwayWhileSomebodyChoseItLeavesTheBoxWaiting() {
        val all = move.flat() - "r:r1"
        assertEquals(Rest.ASK.id, move.taking(all).get(1)!!.to)
    }

    @Test fun numbersComeFromThePhonesOwnThenFarAway() {
        val m = move.copy(shared = true, pool = listOf(7, 6, 1, 12), spare = 3)
        assertEquals(listOf(6, 7, 12, 3001, 3002), (0..4).map(m::next))
        assertEquals(3002, m.copy(things = m.things + Thing(3001, "r1"), pool = emptyList()).next())
        assertEquals(3, move.next()); assertEquals("r3qx", move.copy(tag = "qx").withRoom("Hall").rooms.last().id)
    }

    @Test fun onlyTheLinkOpensWhatWasLocked() {
        val lock = Lock.new(); val text = "passports in box 4".encodeToByteArray()
        val sealed = lock.seal("record a", text)
        assertArrayEquals(text, Lock(lock.secret).open("record a", sealed))
        assertNull(lock.open("record b", sealed)); assertNull(Lock.new().open("record a", sealed)); assertNull(lock.open("record a", sealed.copyOf(9)))
        assertNull(lock.open("record a", sealed.copyOf().also { it[20] = (it[20] + 1).toByte() }))
        assertFalse(sealed.decodeToString().contains("passports")); assertNotEquals(sealed.toList(), lock.seal("record a", text).toList())
        assertEquals(setOf(lock.id, lock.auth, lock.secret).size, 3); assertEquals(22, lock.id.length); assertEquals(43, lock.auth.length)
        // Fixed for good: a changed derivation would lock every family out of its move.
        val fixed = Lock(Lock.b64(ByteArray(32) { it.toByte() }))
        assertEquals(ID_OF_FIXED, fixed.id + " " + fixed.alias("t:one"))
    }

    @Test fun onlyLinksToTheFamilysOwnServiceAreFollowed() {
        val s = Lock.new().secret; val host = "housemove-family.example.workers.dev"
        assertEquals(Link("https://$host", s), Link.read("Here it is: https://$host/#$s", host))
        assertEquals(Link("https://$host", s), Link.read("housemove3://join/$host/$s", host))
        assertNull(Link.read("https://elsewhere.example/#$s", host)); assertNull(Link.read("https://$host/#${s.drop(1)}", host)); assertNull(Link.read("https://$host/#${s}x", host))
        assertNull(Link.read("http://127.0.0.1:8799/#$s", host)); assertEquals(Link("http://127.0.0.1:8799", s), Link.read("http://127.0.0.1:8799/#$s", host, local = true))
        assertNull(Link.read("https://evil.example/#$s", "", local = true))
        assertEquals("https://$host/#$s", Link("https://$host", s).toString())
    }

    private companion object { const val ID_OF_FIXED = "3MolTCRPTEguC0WDodLHLg OHMv_ZhYf7TeR-8qrv7n4Q" }
}
