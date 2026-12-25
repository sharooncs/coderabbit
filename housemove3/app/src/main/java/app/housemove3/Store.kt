package app.housemove3

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** Words shown at the bottom for a few seconds after something was done, with Undo when there is something to undo. */
data class Note(val words: String, val undo: Boolean, val id: Int)

val MoveJson = Json { ignoreUnknownKeys = true; encodeDefaults = true }

/**
 * The move, on this phone: one file and a folder of photos. Changed on the main thread, written in order on another. Each
 * save goes to a new file that then takes the old one's place, and the one before is kept, so a phone that dies half way
 * through a save loses at most that last tap.
 */
class Store(val dir: File, private val writer: ExecutorService = Executors.newSingleThreadExecutor()) {
    private val file = File(dir, "move.json")
    private val previous = File(dir, "move.previous.json")
    private val photos = File(dir, "photos").apply { mkdirs() }
    private val small = File(dir, "small").apply { mkdirs() }

    var move by mutableStateOf(Move())
        private set
    var note by mutableStateOf<Note?>(null)
        private set

    /** The phone would not save: it is full, most likely. Shown until a save works again. */
    var cannotSave by mutableStateOf(false)
        private set

    /** Goes up when a photo arrives from another phone, so that what shows it looks again. */
    var arrived by mutableIntStateOf(0)
        private set

    /** Called with the move before and after each change made on this phone, in this order with the saves (Family.kt). */
    var changed: ((Move, Move) -> Unit)? = null

    /** Called for a photo somebody looks at that is not on this phone in full. */
    var wanted: ((String) -> Unit)? = null

    private var undo: Pair<Move, Move>? = null
    private var notes = 0

    init {
        val existed = file.exists() || previous.exists()
        val found = read(file) ?: read(previous)
        if (found != null) {
            move = whole(found)
            clean()
        } else if (existed) {
            // Neither can be read. Keep them for whoever can, and never clear away the photos.
            if (file.exists()) file.copyTo(File(dir, "move.unreadable-${System.currentTimeMillis()}.json"), overwrite = true)
            say("The list on this phone could not be read. Open a saved copy from More.")
        }
    }

    private fun read(f: File): Move? = try {
        if (f.exists()) MoveJson.decodeFromString<Move>(f.readText()) else null
    } catch (_: Exception) {
        null
    }

    fun photo(name: String) = File(photos, "$name.jpg")
    fun small(name: String) = File(small, "$name.jpg")

    /** Every thing has an id of its own, given the first time it is kept. */
    private fun whole(m: Move): Move {
        val things = if (m.things.none { it.id.isEmpty() }) m.things else m.things.map { if (it.id.isEmpty()) it.copy(id = UUID.randomUUID().toString()) else it }
        // Rooms from before 3.2 are in the order they were made.
        val rooms = if (m.rooms.size < 2 || m.rooms.any { it.made != 0 }) m.rooms else m.rooms.mapIndexed { i, r -> r.copy(made = i + 1) }
        return m.copy(things = things, rooms = rooms)
    }

    private fun put(now: Move, tell: Boolean): Boolean {
        val was = move
        val next = whole(now)
        if (next == was) return false
        move = next.copy(rev = was.rev + 1)
        save()
        if (tell) changed?.invoke(was, move)
        return true
    }

    /** Does something the person asked for, says so in [words] and can undo it. */
    fun change(words: String?, what: (Move) -> Move) {
        val was = move
        if (!put(what(was), true)) return
        undo = was to move
        if (words != null) note = Note(words, true, ++notes)
    }

    /** Something nobody has to be told, and that Undo leaves alone. */
    fun quietly(what: (Move) -> Move) { put(what(move), true) }

    /** Takes in what came from the other phones: it is not told back to them. */
    fun adopt(now: Move) { put(now, false) }

    fun photoArrived() { arrived++ }

    fun say(words: String) { note = Note(words, false, ++notes) }
    fun hush(id: Int) { if (note?.id == id) note = null }

    /** Takes back the last thing done here, and only that: what others did meanwhile, and what the phone read, stays. */
    fun undo() {
        val (was, then) = undo ?: return
        undo = null
        note = null
        put(revert(move, then, was), true)
    }

    private fun save() {
        val m = move
        writer.execute {
            cannotSave = try {
                val next = File(dir, "move.new.json")
                FileOutputStream(next).use { it.write(MoveJson.encodeToString(m).encodeToByteArray()); it.fd.sync() }
                if (file.exists()) { previous.delete(); file.renameTo(previous) }
                !next.renameTo(file)
            } catch (_: Exception) {
                true
            }
        }
    }

    /** Keeps [text] in [name] beside the move, after the saves asked for so far. */
    fun keep(name: String, text: () -> String) = writer.execute {
        try {
            val next = File(dir, "$name.new")
            FileOutputStream(next).use { it.write(text().encodeToByteArray()); it.fd.sync() }
            next.renameTo(File(dir, name))
        } catch (_: Exception) {
            cannotSave = true
        }
    }

    /** Waits for the saves under way. */
    fun settle() { writer.submit { }.get(5, TimeUnit.SECONDS) }

    /** Clears away photos nothing points to any more (removed things, a copy that was replaced). Only at the start. */
    private fun clean() {
        val kept = (move.things.flatMap { it.photos } + move.waiting).toSet()
        for (d in listOf(photos, small)) d.listFiles()?.forEach { if (it.nameWithoutExtension !in kept) it.delete() }
    }
}
