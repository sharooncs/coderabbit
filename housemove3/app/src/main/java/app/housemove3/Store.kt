package app.housemove3

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File
import java.io.FileOutputStream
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

    private var before: Move? = null
    private var notes = 0

    init {
        val existed = file.exists() || previous.exists()
        val found = read(file) ?: read(previous)
        if (found != null) {
            move = found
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

    /** Does something the person asked for, says so in [words] and can undo it. */
    fun change(words: String?, what: (Move) -> Move) {
        val was = move
        val now = what(was)
        if (now == was) return
        before = was
        move = now
        save()
        if (words != null) note = Note(words, true, ++notes)
    }

    /** Something nobody has to be told, and that Undo leaves alone. */
    fun quietly(what: (Move) -> Move) {
        val now = what(move)
        if (now == move) return
        move = now
        save()
    }

    fun say(words: String) { note = Note(words, false, ++notes) }
    fun hush(id: Int) { if (note?.id == id) note = null }

    fun undo() {
        val was = before ?: return
        before = null
        note = null
        // What the phone has read in a photo since is kept.
        val seen = move.things.associate { it.photos.firstOrNull() to it.seen }
        move = was.copy(things = was.things.map { t -> if (t.seen == null) t.copy(seen = seen[t.photos.firstOrNull()]) else t })
        save()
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

    /** Waits for the saves under way. */
    fun settle() { writer.submit { }.get(5, TimeUnit.SECONDS) }

    /** Clears away photos nothing points to any more (removed things, a copy that was replaced). Only at the start. */
    private fun clean() {
        val kept = (move.things.flatMap { it.photos } + move.waiting).toSet()
        for (d in listOf(photos, small)) d.listFiles()?.forEach { if (it.nameWithoutExtension !in kept) it.delete() }
    }
}
