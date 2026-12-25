package app.housemove3

import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import kotlinx.serialization.encodeToString

/** A saved copy: one file with the list and every photo, to keep somewhere other than this phone. */
object Copies {
    private const val BEGIN = "housemove3-copy"
    private const val END = "housemove3-end"
    private val PHOTO = Regex("photos/([A-Za-z0-9-]{1,64})\\.jpg")

    fun write(store: Store, move: Move, to: OutputStream) = ZipOutputStream(to.buffered()).use { zip ->
        zip.putNextEntry(ZipEntry(BEGIN)); zip.closeEntry()
        zip.putNextEntry(ZipEntry("move.json"))
        // Without what is this phone's own in a family's move: a copy opens as a move by itself.
        zip.write(MoveJson.encodeToString(move.copy(shared = false, tag = "", pool = emptyList(), spare = 0)).encodeToByteArray())
        zip.closeEntry()
        zip.setLevel(0) // photos are compressed already
        for (name in (move.things.flatMap { it.photos } + move.waiting).distinct()) {
            val f = store.photo(name).takeIf { it.exists() } ?: store.small(name).takeIf { it.exists() } ?: continue
            zip.putNextEntry(ZipEntry("photos/$name.jpg"))
            f.inputStream().use { it.copyTo(zip) }
            zip.closeEntry()
        }
        zip.putNextEntry(ZipEntry(END)); zip.closeEntry()
    }

    /**
     * Reads a copy: its photos go in beside this phone's own, and its list is given back for the caller to use. Null when
     * the file is not a whole copy; then nothing changes.
     */
    fun read(store: Store, from: InputStream): Move? = try {
        var move: Move? = null
        // Copies from 3.2 on say where they end, so that one that was cut short is noticed.
        var whole = true
        ZipInputStream(from.buffered()).use { zip ->
            while (true) {
                val e = zip.nextEntry ?: break
                if (e.name == BEGIN) whole = false
                if (e.name == END) whole = true
                if (e.name == "move.json") move = MoveJson.decodeFromString<Move>(zip.readBytes().decodeToString())
                PHOTO.matchEntire(e.name)?.let { m ->
                    val f = store.photo(m.groupValues[1])
                    if (!f.exists()) {
                        val part = File(f.path + ".part")
                        part.outputStream().use { zip.copyTo(it) }
                        part.renameTo(f)
                    }
                    Photos.makeSmall(store, m.groupValues[1])
                }
            }
        }
        move?.takeIf { whole && (it.rooms.isNotEmpty() || it.things.isNotEmpty()) }
    } catch (_: Exception) {
        null
    }
}
