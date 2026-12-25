package app.housemove3

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The rules of the list alone. */
class ListTest {
    private val rooms = Move().withRoom("Kitchen").withRoom("Bedroom").withRoom("Café corner")
    private val kitchen = rooms.rooms[0].id
    private val bedroom = rooms.rooms[1].id
    private val move = rooms.copy(things = listOf(
        Thing(1, kitchen, words = "Kettle, mugs"), Thing(2, bedroom, words = "phone chargers, lamp"),
        Thing(3, kitchen, seen = "Cup, Kettle, Tableware"), Thing(7, Rest.ASK.id, words = "loft things"), Thing(12, Rest.SELL.id, words = "old clock"),
    ))

    @Test fun numbersGoOnFromTheHighest() { assertEquals(13, move.next()); assertEquals(1, Move().next()) }

    @Test fun theVanTakesWhatHasAPlaceAtTheOtherEnd() = assertEquals(listOf(1, 2, 3), move.moving().map { it.n })

    @Test fun whatIsNotForTheVanIsStillCountedUntilItIsGone() {
        assertEquals(listOf(7, 12), move.stillHere().map { it.n })
        assertEquals(listOf(7), move.edit(12) { it.copy(at = At.GONE) }.stillHere().map { it.n })
    }

    @Test fun searchPutsWhatWasSaidBeforeWhatWasSeen() = assertEquals(listOf(1, 3), move.search("kettle").map { it.n })

    @Test fun searchForgivesPluralsAccentsAndCase() {
        assertEquals(listOf(2), move.search("CHARGER").map { it.n })
        assertEquals(listOf(2), move.search("lamps").map { it.n })
        assertEquals(listOf(4), move.copy(things = listOf(Thing(4, move.rooms[2].id))).search("cafe").map { it.n })
    }

    @Test fun searchNeedsEveryWordAndTakesANumberAlone() {
        assertEquals(listOf(1), move.search("kitchen mugs").map { it.n })
        assertEquals(emptyList<Int>(), move.search("mugs lamp").map { it.n })
        assertEquals(12, move.search("12").first().n)
        assertEquals(emptyList<Thing>(), move.search("  "))
    }

    @Test fun aRoomTakenAwayLeavesItsThingsWaiting() {
        val m = move.without(move.rooms[0])
        assertEquals(listOf(1, 3, 7), m.undecided().map { it.n })
        assertTrue(m.withRoom("Kitchen").rooms.map { it.id }.toSet().size == 3)
    }

    @Test fun sellingSomethingOnTheVanTakesItOff() {
        val m = move.edit(1) { it.copy(at = At.VAN) }.send(1, Rest.SELL.id)
        assertEquals(At.OLD, m.get(1)!!.at)
        assertEquals(At.OLD, m.edit(1) { it.copy(at = At.GONE) }.send(1, kitchen).get(1)!!.at)
        assertEquals(At.VAN, move.edit(1) { it.copy(at = At.VAN) }.send(1, bedroom).get(1)!!.at)
    }

    @Test fun roomsKeepDifferentColoursAndNames() {
        var m = Move()
        repeat(12) { m = m.withRoom("Room $it") }
        assertEquals(12, m.rooms.map { it.color }.toSet().size)
        assertEquals(12, m.withRoom(" room 3 ").rooms.size)
        assertEquals(12, m.withRoom("   ").rooms.size)
        val gap = m.without(m.rooms[4]).withRoom("New")
        assertEquals(12, gap.rooms.map { it.color }.toSet().size)
    }

    @Test fun remindsAboutACopyOnlyWhenThereIsSomethingToLose() {
        val day = 86_400_000L
        val eight = Move(things = (1..8).map { Thing(it, kitchen) })
        assertTrue(!needsCopy(move, 100 * day) && needsCopy(eight, 100 * day))
        assertTrue(!needsCopy(eight.copy(copied = 100 * day, copiedThings = 8), 200 * day))
        assertTrue(!needsCopy(eight.copy(copied = 100 * day, copiedThings = 5), 101 * day))
        assertTrue(needsCopy(eight.copy(things = (1..26).map { Thing(it, kitchen) }, copied = 100 * day, copiedThings = 5), 100 * day))
    }
}
