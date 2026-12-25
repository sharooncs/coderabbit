package app.housemove3

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive

/* The move taken apart into single answers, so that two people changing different things about the same box, or the same
   box while one of them has no signal, both keep what they did. */

/** One answer, when it was given ([t], never going back) and by which phone. The newest answer wins, everywhere the same. */
@Serializable
data class Cell(val t: Long, val by: String, val v: JsonElement) {
    fun beats(o: Cell) = t > o.t || (t == o.t && by > o.by)
}

typealias Answers = Map<String, JsonElement>
typealias Cells = Map<String, Cell>

/** The answer that something is gone. */
const val GONE = "x"
private val NO = JsonNull
private fun j(s: String?) = if (s == null) NO else JsonPrimitive(s)
private fun j(n: Int?) = if (n == null) NO else JsonPrimitive(n)

/** What the family shares of the move: a thing is "t:id", a room "r:id", a line of the last look "c:line". */
fun Move.flat(): Map<String, Answers> = buildMap {
    for (r in rooms) put("r:${r.id}", mapOf("name" to j(r.name), "color" to j(r.color), "made" to j(r.made)))
    for (t in things) put("t:${t.id}", buildMap {
        put("n", j(t.n)); put("to", j(t.to)); put("at", j(t.at.name)); put("words", j(t.words)); put("seen", j(t.seen)); put("was", j(t.was))
        // Each photo by itself: two people adding one each keep both.
        t.photos.forEachIndexed { i, p -> put("p:$p", j(i)) }
    })
    for (c in checks) put("c:$c", mapOf("on" to JsonPrimitive(true)))
}

/** This phone's move with what [all] says about everything that is shared. */
fun Move.taking(all: Map<String, Answers>): Move {
    fun Answers.text(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull
    fun Answers.number(k: String) = (this[k] as? JsonPrimitive)?.intOrNull
    val rooms = all.filterKeys { it.startsWith("r:") }.mapNotNull { (k, a) -> Room(k.drop(2), a.text("name") ?: return@mapNotNull null, a.number("color") ?: 0, a.number("made") ?: 0) }
        .sortedWith(compareBy({ it.made }, { it.id }))
    val known = rooms.mapTo(HashSet()) { it.id }
    return copy(
        rooms = rooms,
        things = all.filterKeys { it.startsWith("t:") }.mapNotNull { (k, a) ->
            val to = a.text("to") ?: return@mapNotNull null
            Thing(
                n = a.number("n") ?: return@mapNotNull null,
                // Its room was taken away on one phone while another chose it: it waits for a new answer.
                to = if (to in known || Rest.of(to) != null) to else Rest.ASK.id,
                at = At.entries.firstOrNull { it.name == a.text("at") } ?: At.OLD,
                words = a.text("words").orEmpty(), seen = a.text("seen"),
                photos = a.filter { (f, v) -> f.startsWith("p:") && v != NO }.entries.sortedWith(compareBy({ it.value.jsonPrimitive.intOrNull ?: 0 }, { it.key })).map { it.key.drop(2) },
                id = k.drop(2), was = a.number("was"),
            )
        }.sortedWith(compareBy({ it.n }, { it.id })),
        checks = all.filter { (k, a) -> k.startsWith("c:") && (a["on"] as? JsonPrimitive)?.booleanOrNull == true }.keys.mapTo(LinkedHashSet()) { it.drop(2) },
    )
}

/** [now] without what changed from [was] to [then], where nobody has changed it again since. */
fun revert(now: Move, then: Move, was: Move): Move {
    val a = was.flat(); val b = then.flat()
    val all = now.flat().toMutableMap()
    for (k in a.keys + b.keys) {
        val old = a[k]; val new = b[k]
        if (old == new) continue
        if (old == null) all.remove(k)
        else if (new == null) { if (k !in all) all[k] = old }
        else all[k]?.let { here ->
            all[k] = here.toMutableMap().apply {
                for (f in old.keys + new.keys) if (old[f] != new[f] && here[f] == new[f] && f != "seen") { val o = old[f]; if (o == null) remove(f) else put(f, o) }
            }
        }
    }
    val back = was.waiting.filter { it !in then.waiting && it !in now.waiting }
    val put = then.waiting.toSet() - was.waiting.toSet()
    return now.taking(all).copy(waiting = back + now.waiting.filter { it !in put })
}

/** What every phone keeps of the shared move, with who said what and when. */
class Book(var cells: Map<String, Cells> = emptyMap(), var clock: Long = 0) {
    /** Answers as they stand, without what is gone. */
    fun flat(): Map<String, Answers> = cells.filterValues { (it[GONE]?.v as? JsonPrimitive)?.booleanOrNull != true }.mapValues { (_, c) -> c.mapValues { it.value.v } - GONE }

    /** Writes down what changed from [before] to [after] on this phone, and gives the names of what it touched. */
    fun write(before: Map<String, Answers>, after: Map<String, Answers>, by: String, now: Long): Set<String> {
        val touched = LinkedHashSet<String>()
        val all = cells.toMutableMap()
        for (k in before.keys + after.keys) {
            val a = before[k]; val b = after[k]
            if (a == b) continue
            clock = maxOf(now, clock + 1)
            val old = all[k].orEmpty()
            all[k] = old + when {
                b == null -> mapOf(GONE to Cell(clock, by, JsonPrimitive(true)))
                a == null -> b.mapValues { Cell(clock, by, it.value) } + (if (old.isEmpty()) emptyMap() else mapOf(GONE to Cell(clock, by, JsonPrimitive(false))))
                else -> (a.keys + b.keys).filter { a[it] != b[it] }.associateWith { Cell(clock, by, b[it] ?: NO) }
            }
            touched += k
        }
        cells = all
        return touched
    }

    /** Puts [theirs] together with what is here. True when this phone then knows more than they do. */
    fun merge(k: String, theirs: Cells): Boolean {
        val mine = cells[k].orEmpty()
        val both = (mine.keys + theirs.keys).associateWith { f -> val m = mine[f]; val t = theirs[f]; if (m == null || (t != null && t.beats(m))) t!! else m }
        for (c in theirs.values) clock = maxOf(clock, c.t)
        cells = cells + (k to both)
        return both != theirs
    }
}
