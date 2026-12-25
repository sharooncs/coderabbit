package app.housemove3

import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.channels.BufferOverflow
import android.content.Intent
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.Path
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.Canvas
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.animateFloatAsState
import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

class HouseMove : Application() {
    val store by lazy { Store(filesDir) }
    val family by lazy { Family(store).also { f -> f.poke = { nudged.tryEmit(Unit); if (f.waiting > 0) FamilyWork.later(this) } } }

    /** Something waits to be sent or fetched, while the app is open. */
    val nudged = MutableSharedFlow<Unit>(extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)
}

class MainActivity : ComponentActivity() {
    override fun onCreate(saved: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(saved)
        val app = application as HouseMove
        if (saved == null) opened(intent)
        setContent { Signs { FamilyLife(app.family, app.nudged, BuildConfig.FAMILY_HOST) { App(app.store, PhoneCamera, PhoneEyes, link) { link = null } } } }
    }

    /** A family's link this app was opened with, until it is answered. */
    private var link by mutableStateOf<Link?>(null)

    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); opened(intent) }
    private fun opened(intent: Intent?) {
        val data = intent?.takeIf { it.action == Intent.ACTION_VIEW }?.dataString ?: return
        val family = (application as HouseMove).family
        val found = Link.read(data, BuildConfig.FAMILY_HOST, BuildConfig.DEBUG)
        when {
            found == null -> (application as HouseMove).store.say("That link is not whole. Ask for it again.")
            family.link?.secret == found.secret -> (application as HouseMove).store.say("This phone is in that move already")
            else -> link = found
        }
    }

    override fun onStop() {
        super.onStop()
        // Whatever was tapped last is on the phone before Android may stop the app.
        runCatching { (application as HouseMove).store.settle() }
    }
}

/** What lies over the three screens: "" for nothing, else a word and perhaps a number ("thing 12"). */
@Stable
class Over(private val get: () -> String, private val set: (String) -> Unit) {
    val what get() = get().substringBefore(' ')
    val n get() = get().substringAfter(' ', "").toIntOrNull() ?: 0
    fun show(what: String, n: Int? = null) = set(if (n == null) what else "$what $n")
    fun close() = set("")
}

@Composable
fun App(store: Store, camera: Viewfinder, eyes: Eyes, link: Link? = null, onLink: () -> Unit = {}) {
    var tab by rememberSaveable { mutableStateOf("pack") }
    var over by rememberSaveable { mutableStateOf("") }
    var unloading by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    val sheet = Over({ over }, { over = it })
    val move = store.move

    // The phone reads each new photo by itself, one after another.
    val unread = move.things.firstOrNull { it.seen == null && it.photos.isNotEmpty() }?.photos?.first()
    LaunchedEffect(unread) {
        if (unread != null) {
            val file = store.photo(unread).takeIf { it.exists() } ?: store.small(unread)
            val seen = try { eyes.look(file) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { "" }
            store.quietly { m -> m.copy(things = m.things.map { if (it.photos.firstOrNull() == unread) it.copy(seen = seen) else it }) }
        }
    }

    Box(Modifier.fillMaxSize().background(look.ground)) {
        if (link != null) {
            BackHandler { onLink() }
            JoinScreen(store, link, onLink)
        } else if (!move.started) {
            RoomsScreen(store, first = true) { store.quietly { it.copy(started = true) } }
        } else {
            BackHandler(over.isEmpty() && tab != "pack") { tab = "pack" }
            Column(Modifier.fillMaxSize()) {
                // Pack, and Find's house, reach up under the status bar by themselves.
                Box(Modifier.weight(1f).windowInsetsPadding(WindowInsets.safeDrawing.only(if (tab == "pack") WindowInsetsSides.Horizontal else WindowInsetsSides.Top + WindowInsetsSides.Horizontal))) {
                    when (tab) {
                        "pack" -> PackScreen(store, sheet)
                        "move" -> MoveScreen(store, sheet, unloading) { unloading = it }
                        else -> FindScreen(store, sheet, query) { query = it }
                    }
                }
                Tabs(tab) { tab = it }
            }
            if (over.isNotEmpty()) {
                BackHandler { sheet.close() }
                Box(Modifier.fillMaxSize().background(look.ground)) {
                    when (sheet.what) {
                        "camera" -> CameraScreen(store, camera, sheet)
                        "place" -> PlaceScreen(store, sheet)
                        "thing" -> ThingScreen(store, sheet)
                        "ask" -> AskScreen(store, sheet)
                        "sign" -> SignScreen(store, sheet)
                        "more" -> MoreScreen(store, sheet)
                        "family" -> FamilyScreen(store, sheet)
                        "rewrite" -> RewriteScreen(store, sheet)
                        "rooms" -> RoomsScreen(store, first = false) { sheet.close() }
                    }
                }
            }
        }
        Column(
            Modifier.align(Alignment.BottomCenter).windowInsetsPadding(WindowInsets.safeDrawing).padding(horizontal = 12.dp)
                .padding(bottom = if (over.isEmpty() && move.started) 84.dp else 12.dp),
            Arrangement.spacedBy(8.dp),
        ) {
            if (store.cannotSave) Bar("This phone could not save that. Free some space, then tap anything again.")
            store.note?.let { note ->
                LaunchedEffect(note.id) { delay(if (note.undo) 6_000 else 7_000); store.hush(note.id) }
                Bar(note.words, if (note.undo) ({ store.undo() }) else null)
            }
        }
    }
}

@Composable
private fun Bar(words: String, undo: (() -> Unit)? = null) = Row(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(look.ink).heightIn(min = 58.dp).padding(start = 18.dp, end = 6.dp)
        .semantics { liveRegion = LiveRegionMode.Polite },
    verticalAlignment = Alignment.CenterVertically,
) {
    Say(words, Modifier.weight(1f).padding(vertical = 10.dp), look.ground, bold = true)
    if (undo != null) Box(Modifier.clip(Round).press(onClick = undo).heightIn(min = 48.dp).padding(horizontal = 16.dp), Alignment.Center) {
        Text("Undo", color = look.ground, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = 22.sp)
    }
}

@Composable
private fun Tabs(now: String, go: (String) -> Unit) = Column(Modifier.background(look.ground)) {
    Spacer(Modifier.fillMaxWidth().height(1.dp).background(look.line))
    Row(Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal))) {
        for ((id, words, icon) in listOf(Triple("pack", "Pack", Icons.pack), Triple("move", "Move", Icons.move), Triple("find", "Find", Icons.find))) {
            val on = id == now
            val ink = look.ink
            // The one you are on is underlined with the marker.
            val line by animateFloatAsState(if (on) 1f else 0f, tween(if (on) 260 else 90), label = "tab")
            Column(Modifier.weight(1f).springy(on = on) { go(id) }.padding(top = 9.dp, bottom = 5.dp), Arrangement.spacedBy(3.dp), Alignment.CenterHorizontally) {
                Icon(icon, 26.dp, if (on) ink else look.dim)
                Text(words, color = if (on) ink else look.dim, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = 21.dp.fixed)
                Canvas(Modifier.size(58.dp, 8.dp)) {
                    if (line > 0f) drawPath(Path().apply { moveTo(2.dp.toPx(), size.height * .62f); quadraticTo(size.width * .4f * line, size.height * .18f, size.width * line, size.height * .48f) }, ink, style = Stroke(4.5.dp.toPx(), cap = StrokeCap.Round))
                }
            }
        }
    }
}
