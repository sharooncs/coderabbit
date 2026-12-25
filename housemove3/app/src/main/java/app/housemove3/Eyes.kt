package app.housemove3

import android.graphics.BitmapFactory
import com.google.android.gms.tasks.Task
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

/** Reads a photo so that search can find what nobody typed. A helper only: whatever goes wrong, the box is saved. */
fun interface Eyes {
    /** What is in [photo], as words with commas between; empty when nothing was made out. */
    suspend fun look(photo: File): String
}

/** Google's ML Kit with its models inside the app: it works with no signal and the photo stays on the phone. */
object PhoneEyes : Eyes {
    private val labels by lazy { ImageLabeling.getClient(ImageLabelerOptions.Builder().setConfidenceThreshold(0.62f).build()) }
    private val text by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

    override suspend fun look(photo: File): String = withContext(Dispatchers.Default) {
        val picture = BitmapFactory.decodeFile(photo.path) ?: return@withContext ""
        val image = InputImage.fromBitmap(picture, 0)
        val things = labels.process(image).result().sortedByDescending { it.confidence }.map { it.text }
        val words = text.process(image).result().text.split(Regex("[^\\p{L}\\p{N}'-]+"))
            .filter { w -> w.length >= 3 && w.count(Char::isLetter) >= 3 }
        (things.take(8) + words.take(40)).distinctBy { plain(it) }.joinToString(", ")
    }

    private suspend fun <T> Task<T>.result(): T = suspendCancellableCoroutine { c ->
        addOnSuccessListener { c.resume(it) }
        addOnFailureListener { c.resumeWithException(it) }
    }
}
