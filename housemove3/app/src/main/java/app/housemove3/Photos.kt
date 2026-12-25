package app.housemove3

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.UUID
import kotlin.math.max
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Photos as the app keeps them: upright, no larger than needed, with a small one beside each for the lists. */
object Photos {
    private const val FULL = 1600
    private const val SMALL = 420

    /** Takes in the picture [open] gives (called more than once) and gives its name, or null when it is not a picture. */
    fun take(store: Store, open: () -> InputStream?): String? = try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open()?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val longest = max(bounds.outWidth, bounds.outHeight)
        if (longest <= 0) null else {
            var sample = 1
            while (longest / (sample * 2) >= FULL) sample *= 2
            val raw = open()?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
            val turn = open()?.use { ExifInterface(it).rotationDegrees } ?: 0
            if (raw == null) null else UUID.randomUUID().toString().also { name ->
                val full = fit(raw, FULL, turn)
                write(full, store.photo(name), 84)
                write(fit(full, SMALL, 0), store.small(name), 80)
            }
        }
    } catch (_: Exception) {
        null
    } catch (_: OutOfMemoryError) {
        null
    }

    /** When the picture was taken, to put several in the order they were taken; null when it does not say. */
    fun taken(open: () -> InputStream?): String? = try {
        open()?.use { ExifInterface(it).getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL) }
    } catch (_: Exception) {
        null
    }

    fun makeSmall(store: Store, name: String) {
        if (store.small(name).exists()) return
        BitmapFactory.decodeFile(store.photo(name).path)?.let { write(fit(it, SMALL, 0), store.small(name), 80) }
    }

    private fun fit(b: Bitmap, longest: Int, turn: Int): Bitmap {
        val k = minOf(1f, longest.toFloat() / max(b.width, b.height))
        if (k == 1f && turn == 0) return b
        val m = Matrix().apply { postScale(k, k); postRotate(turn.toFloat()) }
        return Bitmap.createBitmap(b, 0, 0, b.width, b.height, m, true)
    }

    private fun write(b: Bitmap, f: File, quality: Int) {
        val part = File(f.path + ".part")
        FileOutputStream(part).use { if (!b.compress(Bitmap.CompressFormat.JPEG, quality, it)) error("not written") }
        if (!part.renameTo(f)) error("not written")
    }

    private val cache = object : LruCache<String, ImageBitmap>((Runtime.getRuntime().maxMemory() / 6 / 1024).toInt()) {
        override fun sizeOf(key: String, value: ImageBitmap) = (value.width * value.height * 4 / 1024).coerceAtLeast(1)
    }

    fun ready(f: File): ImageBitmap? = cache.get(f.path)

    /** The picture in [f], or while that is not here the one in [other]. */
    suspend fun load(f: File, other: File): ImageBitmap? = ready(f) ?: withContext(Dispatchers.IO) {
        val from = if (f.exists()) f else other
        ready(from) ?: BitmapFactory.decodeFile(from.path)?.asImageBitmap()?.also { cache.put(from.path, it) }
    }
}

/** The photo [name], once it is read; the small one unless [full]. If one of the two is missing the other stands in. */
@Composable
fun photoOf(store: Store, name: String?, full: Boolean = false): ImageBitmap? {
    if (name == null) return null
    val f = if (full) store.photo(name) else store.small(name)
    var got by remember(f.path) { mutableStateOf(Photos.ready(f) ?: if (full) Photos.ready(store.small(name)) else null) }
    LaunchedEffect(f.path, store.arrived) {
        if (Photos.ready(f) != null && got != null) return@LaunchedEffect
        got = Photos.load(f, if (full) store.small(name) else store.photo(name)) ?: got
        if (full && !f.exists()) store.wanted?.invoke(name)
    }
    return got
}
