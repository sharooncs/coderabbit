package app.housemove3

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.io.File

/** Takes a photo when called; [done] gets the file, or null with nothing taken. */
typealias Snap = (done: (File?) -> Unit) -> Unit

/** Draws what the camera sees and hands over [Snap] once it can take a photo. The tests use one of their own. */
fun interface Viewfinder {
    @Composable
    fun Show(modifier: Modifier, ready: (Snap?) -> Unit)
}

/** The phone's own camera, once its person allows it. */
object PhoneCamera : Viewfinder {
    @Composable
    override fun Show(modifier: Modifier, ready: (Snap?) -> Unit) {
        val context = LocalContext.current
        val activity = LocalActivity.current
        fun allowed() = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        var may by remember { mutableStateOf(allowed()) }
        var refused by remember { mutableStateOf(false) }
        val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { may = it; refused = !it }
        LaunchedEffect(Unit) { if (!may) ask.launch(Manifest.permission.CAMERA) }
        LifecycleResumeEffect(Unit) { may = allowed(); onPauseOrDispose { } }
        if (may) return Live(modifier, ready)
        Column(modifier.background(Color(0xFF0C0C0D)).padding(28.dp), Arrangement.spacedBy(14.dp, Alignment.CenterVertically)) {
            Head("The camera is switched off for HouseMove", color = Color.White)
            Say("Allow it to photograph your boxes. The photos stay on this phone.", color = Color.White)
            if (refused) Box(Modifier.background(Color.White, Round).press {
                // Android asks only so many times; after that the switch is in Settings.
                if (activity != null && activity.shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) ask.launch(Manifest.permission.CAMERA)
                else context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }.padding(horizontal = 22.dp, vertical = 15.dp)) { Say("Allow camera", color = Color.Black, bold = true) }
        }
    }

    @Composable
    private fun Live(modifier: Modifier, ready: (Snap?) -> Unit) {
        val context = LocalContext.current
        val owner = LocalLifecycleOwner.current
        val view = remember { PreviewView(context).apply { scaleType = PreviewView.ScaleType.FILL_CENTER; implementationMode = PreviewView.ImplementationMode.COMPATIBLE } }
        var broken by remember { mutableStateOf(false) }
        DisposableEffect(owner) {
            val main = ContextCompat.getMainExecutor(context)
            val coming = ProcessCameraProvider.getInstance(context)
            var cameras: ProcessCameraProvider? = null
            var gone = false
            coming.addListener({
                if (gone) return@addListener
                try {
                    val provider = coming.get()
                    cameras = provider
                    val preview = Preview.Builder().build().apply { surfaceProvider = view.surfaceProvider }
                    val take = ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).setFlashMode(ImageCapture.FLASH_MODE_AUTO).build()
                    provider.unbindAll()
                    val which = if (provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA
                    provider.bindToLifecycle(owner, which, preview, take)
                    ready { done ->
                        val file = File(context.cacheDir, "snap-${System.nanoTime()}.jpg")
                        view.display?.let { take.targetRotation = it.rotation }
                        take.takePicture(ImageCapture.OutputFileOptions.Builder(file).build(), main, object : ImageCapture.OnImageSavedCallback {
                            override fun onImageSaved(result: ImageCapture.OutputFileResults) = done(file)
                            override fun onError(e: ImageCaptureException) { file.delete(); done(null) }
                        })
                    }
                } catch (_: Exception) {
                    broken = true
                }
            }, main)
            onDispose { gone = true; ready(null); try { cameras?.unbindAll() } catch (_: Exception) { } }
        }
        Box(modifier.background(Color(0xFF0C0C0D)), Alignment.Center) {
            if (broken) Say("The camera did not start. Close other apps that use it, or use photos from the phone.", Modifier.padding(28.dp), Color.White)
            else AndroidView({ view }, Modifier.fillMaxSize())
        }
    }
}
