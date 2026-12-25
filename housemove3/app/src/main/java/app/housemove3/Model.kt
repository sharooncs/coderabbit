package app.housemove3

import java.text.Normalizer
import kotlinx.serialization.Serializable

/** Where a thing is. */
@Serializable
enum class At { OLD, VAN, NEW, OPEN, GONE }

/** A room of the new home; [color] is its place in the palette (Kit.kt). Colour means a room and nothing else. [made] puts them in order. */
@Serializable
data class Room(val id: String, val name: String, val color: Int, val made: Int = 0)

/**
 * Anything that moves: a box, a sofa, a suitcase. It has a number written on it, photos and one answer to "Where does it
 * go?" ([to]: a room's id, or one of [Rest]). [words] is what its person said or typed; [seen] what the phone read in the
 * photo by itself, null until it has looked. [id] is the same on every phone of the family, whatever happens to the number;
 * [was] is the number still written on it when two phones had used the same one.
 */
@Serializable
data class Thing(
    val n: Int,
    val to: String,
    val at: At = At.OLD,
    val words: String = "",
    val seen: String? = null,
    val photos: List<String> = emptyList(),
    val id: String = "",
    val was: Int? = null,
)

/** Everything. [waiting] are photos taken and not yet given a room; [copied] is when a copy was last saved.
 * The last five are this phone's own and never leave it: in a family's move [tag] names the phone, [pool] are numbers no
 * other phone will use, and [spare] is where it goes on when those run out with no signal. [rev] counts the changes. */
@Serializable
data class Move(
    val rooms: List<Room> = emptyList(),
    val things: List<Thing> = emptyList(),
    val waiting: List<String> = emptyList(),
    val checks: Set<String> = emptySet(),
    val started: Boolean = false,
    val copied: Long = 0,
    val copiedThings: Int = 0,
    val shared: Boolean = false,
    val tag: String = "",
    val pool: List<Int> = emptyList(),
    val spare: Int = 0,
    val rev: Long = 0,
)

/** The answers to "Where does it go?" that are not rooms. */
enum class Rest(val id: String, val label: String) {
    CAR("car", "With us"), STORE("store", "Storage"), ASK("ask", "Not sure"),
    SELL("sell", "Sell"), GIVE("give", "Give away"), BIN("bin", "Bin");

    companion object {
        fun of(id: String) = entries.firstOrNull { it.id == id }
        val stays = setOf(SELL.id, GIVE.id, BIN.id)
    }
}

/** Not coming to the new home. */
val Thing.stays get() = to in Rest.stays
val Thing.whereabouts: String get() = when (at) {
    At.OLD -> "At the old home"
    At.VAN -> "On the van"
    At.NEW -> if (to == Rest.STORE.id) "In storage" else "At the new home, still closed"
    At.OPEN -> if (to == Rest.STORE.id) "In storage, opened" else "At the new home, opened"
    At.GONE -> "Gone"
}
val Thing.undecided get() = to == Rest.ASK.id

fun Move.name(to: String): String = rooms.firstOrNull { it.id == to }?.name ?: Rest.of(to)?.label ?: "Not sure"
fun Move.get(n: Int): Thing? = things.firstOrNull { it.n == n }

/** The number for the next box, or for the [ahead]th after it. */
fun Move.next(ahead: Int = 0): Int {
    val highest = things.maxOfOrNull { it.n } ?: 0
    if (!shared) return highest + 1 + ahead
    val used = things.mapTo(HashSet()) { it.n }
    val mine = pool.filter { it !in used }.sorted()
    mine.getOrNull(ahead)?.let { return it }
    // No signal for a long time: go on in a thousand of its own, far from everybody else's.
    val from = 1000 * spare.coerceAtLeast(1) + 1
    return generateSequence(maxOf(from, (used.filter { it / 1000 == from / 1000 }.maxOrNull() ?: 0) + 1)) { it + 1 }.elementAt(ahead - mine.size)
}
fun Move.edit(n: Int, change: (Thing) -> Thing): Move = copy(things = things.map { if (it.n == n) change(it) else it })

/** What goes on the van: everything with a place at the other end. */
fun Move.moving(): List<Thing> = things.filter { !it.stays && !it.undecided }.sortedBy { it.n }
/** Still at the old home and not for the van: nobody has decided, or it is to be sold, given away or binned. */
fun Move.stillHere(): List<Thing> = things.filter { it.at == At.OLD && (it.stays || it.undecided) }.sortedBy { it.n }
fun Move.undecided(): List<Thing> = things.filter { it.undecided }.sortedBy { it.n }

/** Gives thing [n] another answer. Things that stay are never on the van; one that comes after all starts at home again. */
fun Move.send(n: Int, to: String): Move = edit(n) {
    val at = when {
        to in Rest.stays -> if (it.at == At.GONE) At.GONE else At.OLD
        it.at == At.GONE -> At.OLD
        else -> it.at
    }
    it.copy(to = to, at = at)
}

/** Removes a room; what was going there waits for a new answer. */
fun Move.without(room: Room): Move =
    copy(rooms = rooms - room, things = things.map { if (it.to == room.id) it.copy(to = Rest.ASK.id) else it })

fun Move.withRoom(name: String): Move {
    val clean = name.trim().replace(Regex("\\s+"), " ").take(24)
    if (clean.isEmpty() || rooms.any { it.name.equals(clean, ignoreCase = true) }) return this
    val id = "r" + ((rooms.mapNotNull { r -> r.id.drop(1).takeWhile(Char::isDigit).toIntOrNull() }.maxOrNull() ?: 0) + 1) + tag
    val color = (0 until PALETTE_SIZE).minBy { c -> rooms.count { it.color == c } * PALETTE_SIZE + c }
    return copy(rooms = rooms + Room(id, clean, color, (rooms.maxOfOrNull { it.made } ?: 0) + 1))
}

/** Lower case, no accents: "Café" is found by "cafe". */
fun plain(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase()

/**
 * What matches [query], best first: a number typed alone, then what was said, then the room, then what the phone saw.
 * Every word has to match somewhere; "chargers" finds "charger" and the other way round.
 */
fun Move.search(query: String): List<Thing> {
    val words = plain(query).split(Regex("[\\s,]+")).filter { it.isNotEmpty() }
    if (words.isEmpty()) return emptyList()
    fun has(text: String, w: String) = text.contains(w) || (w.length > 3 && w.endsWith("s") && text.contains(w.dropLast(1)))
    return things.mapNotNull { t ->
        val said = plain(t.words)
        val room = plain(name(t.to))
        val seen = plain(t.seen.orEmpty())
        val score = words.map { w ->
            when {
                w == t.n.toString() -> 0
                has(said, w) -> 1
                has(room, w) -> 2
                has(seen, w) -> 3
                else -> return@mapNotNull null
            }
        }
        score.sum() to t
    }.sortedWith(compareBy({ it.first }, { it.second.n })).map { it.second }
}
