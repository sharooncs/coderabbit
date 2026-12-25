package app.housemove3

import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import com.google.zxing.qrcode.encoder.Encoder
import java.io.IOException
import java.text.DateFormat
import java.util.Date
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/** The family's side of the app, for the screens that need it. [base] is where the service is; empty when there is none. */
class FamilyPart(val family: Family, val base: String) { val offered get() = base.isNotEmpty() || family.on }

val LocalFamily = staticCompositionLocalOf<FamilyPart> { error("no family") }

/**
 * Keeps the phone and the family the same while the app is open: at once when something changes here or there, and every
 * half minute in case a word got lost.
 */
@Composable
fun FamilyLife(family: Family, nudged: Flow<Unit>, host: String, content: @Composable () -> Unit) {
    val owner = LocalLifecycleOwner.current
    val base = when { host.isEmpty() -> ""; host.contains("://") -> host; else -> "https://$host" }
    LaunchedEffect(family.link, owner) {
        val link = family.link ?: return@LaunchedEffect
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            val heard = MutableSharedFlow<Unit>(extraBufferCapacity = 1, onBufferOverflow = kotlinx.coroutines.channels.BufferOverflow.DROP_OLDEST)
            // The line to the service, taken up again whenever it drops.
            launch {
                val net = Net(link.base, Lock(link.secret))
                var wait = 1_000L
                while (true) {
                    val ended = kotlinx.coroutines.CompletableDeferred<Unit>()
                    val since = System.currentTimeMillis()
                    val line = net.listen({ heard.tryEmit(Unit) }, { ended.complete(Unit) })
                    try { ended.await() } finally { line.cancel() }
                    wait = if (System.currentTimeMillis() - since > 60_000) 1_000 else (wait * 2).coerceAtMost(30_000)
                    delay(wait)
                }
            }
            var pause = 2_000L
            while (true) {
                val ok = family.round()
                pause = if (ok) 30_000 else (pause * 2).coerceIn(2_000, 30_000)
                if (family.reach == Reach.LOST) pause = 300_000
                withTimeoutOrNull(pause) { merge(heard, nudged).first() }
                delay(250) // several taps in a row go together
            }
        }
    }
    CompositionLocalProvider(LocalFamily provides remember(family, base) { FamilyPart(family, base) }, content = content)
}

/** Sends what still waits once there is signal, also when the app has been closed. */
class FamilyWork(context: Context, p: WorkerParameters) : CoroutineWorker(context, p) {
    override suspend fun doWork(): Result = withContext(Dispatchers.Main) {
        val family = (applicationContext as HouseMove).family
        if (!family.on || family.waiting == 0 || family.round()) Result.success() else Result.retry()
    }

    companion object {
        fun later(context: Context) {
            val work = OneTimeWorkRequestBuilder<FamilyWork>().setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setInitialDelay(20, TimeUnit.SECONDS).setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS).build()
            runCatching { WorkManager.getInstance(context).enqueueUniqueWork("family", ExistingWorkPolicy.REPLACE, work) }
        }
    }
}

/** People on the first screen: a dot says how it stands once the move is shared. */
@Composable
fun FamilyButton(ink: Color, onClick: () -> Unit) {
    val part = LocalFamily.current
    if (!part.offered) return
    val on = part.family.on
    val fresh = part.family.reach == Reach.FRESH && part.family.waiting == 0
    Box(Modifier.size(50.dp).semantics { contentDescription = if (!on) "Family" else if (fresh) "Family, up to date" else "Family, not up to date" }) {
        Box(Modifier.fillMaxSize().clip(CircleShape).then(if (on) Modifier.background(ink) else Modifier.border(2.dp, ink, CircleShape)).press(onClick = onClick), Alignment.Center) { Icon(Icons.family, 27.dp, if (on) look.card.lit else ink) }
        if (on) Canvas(Modifier.size(17.dp).align(Alignment.TopEnd)) {
            drawCircle(Color(0xFFE2B781)); if (fresh) drawCircle(ink, size.width * .32f) else drawCircle(ink, size.width * .27f, style = androidx.compose.ui.graphics.drawscope.Stroke(2.2.dp.toPx()))
        }
    }
}

/** What this phone is called among the others: its owner's name for it, where Android gives that. */
@Composable
private fun ownName(): String {
    val context = LocalContext.current
    return remember { runCatching { Settings.Global.getString(context.contentResolver, "device_name") }.getOrNull()?.takeIf { it.isNotBlank() }?.take(24) ?: Build.MODEL.take(24) }
}

private fun why(e: Throwable) = when {
    e is Refused && e.code == 404 -> "This move is not shared any more. Ask for a new link."
    e is Refused && e.code == 507 -> "The family service is full."
    e is Refused -> "The family service said no (${e.code}). Try again in a minute."
    e is IOException -> "No signal. Try again when the phone is online."
    else -> "That did not work. Try again."
}

@Composable
fun FamilyScreen(store: Store, over: Over) {
    val part = LocalFamily.current
    val family = part.family
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val card = look.card
    val own = ownName()
    var name by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var wrong by remember { mutableStateOf<String?>(null) }
    var stopping by rememberSaveable { mutableStateOf(false) }
    val link = family.link

    fun go(what: suspend () -> Unit) {
        if (busy) return
        busy = true; wrong = null
        scope.launch { try { what() } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { wrong = why(e) } finally { busy = false } }
    }

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState())) {
            if (link == null) {
                HomeScene(store.move, Modifier.fillMaxWidth().aspectRatio(400f / 230f))
                Column(Modifier.padding(16.dp, 22.dp, 16.dp, 90.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
                    Head("Pack together", size = 42.sp)
                    Say("Send one link. Whoever opens it sees every box, packs on their own phone, and can tap boxes on and off the van. There are no accounts.", size = 18.sp)
                    Say("Boxes and photos are locked on this phone first. Only phones with the link can open them.", color = look.dim)
                    Head("What should the family call this phone?", Modifier.padding(top = 6.dp), 24.sp)
                    Field(name, { name = it.take(24) }, "Your name", hint = own)
                    MainButton(if (busy) "One moment…" else "Make the family link", on = !busy) { go { family.start(part.base, name.ifBlank { own }) } }
                    wrong?.let { Say(it, bold = true) }
                }
            } else {
                // The link as the shipping label on a carton.
                Box(Modifier.fillMaxWidth().drawBehind { cartonSide(card, 14.dp.toPx()) }.padding(start = 20.dp, end = 20.dp, top = statusTop + 14.dp, bottom = 40.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Head("Family", Modifier.fillMaxWidth().padding(end = 60.dp), 42.sp, card.ink)
                        Column(Modifier.widthIn(max = 330.dp).fillMaxWidth().background(Color.White, RoundedCornerShape(5.dp)).padding(20.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                            Head("Scan to join this move", size = 25.sp, color = Color(0xFF121314), align = TextAlign.Center)
                            Qr(link.toString(), Modifier.fillMaxWidth().aspectRatio(1f))
                            Say("With another phone’s camera", color = Color(0xFF55585C), size = 16.sp)
                        }
                    }
                }
                Column(Modifier.padding(16.dp, 6.dp, 16.dp, 90.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
                    MainButton("Send the link") {
                        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Pack with me in HouseMove 3. Open this on your Android phone:\n$link")
                        runCatching { context.startActivity(Intent.createChooser(send, null)) }
                    }
                    Say("Whoever has this link can see and change every box, so send it only to family.", color = look.dim)
                    Head("Phones in this move", Modifier.padding(top = 8.dp), 27.sp)
                    val tint = listOf(0, 4, 3, 7, 9, 1, 2, 5, 6)
                    family.members.forEachIndexed { i, m ->
                        Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                            Canvas(Modifier.size(52.dp, 46.dp)) { shutBox(Rect(Offset.Zero, Size(size.width, size.height * .96f)), card, null, tintOf(tint[i % tint.size])) }
                            Column(Modifier.weight(1f)) {
                                Head(m.name, size = 23.sp, lines = 1)
                                Say(if (m.here) "This phone" else "Here ${ago(m.seen)}", color = look.dim, size = 16.sp)
                            }
                        }
                    }
                    Say(standing(family), Modifier.padding(top = 4.dp), bold = true)
                    if (stopping) Column(Modifier.paper().padding(16.dp), Arrangement.spacedBy(10.dp)) {
                        Head("Stop sharing?", size = 26.sp)
                        Say("Every phone keeps the boxes it has now, but what you do no longer reaches the others.")
                        MainButton(if (busy) "One moment…" else "Stop for everyone", on = !busy) { go { family.leave(true); stopping = false; store.say("Not shared any more. The link opens nothing now.") } }
                        LineButton("Only this phone leaves", Modifier.fillMaxWidth()) { go { family.leave(false); stopping = false; store.say("This phone has left. It keeps its boxes.") } }
                        LineButton("Keep sharing", Modifier.fillMaxWidth()) { stopping = false }
                    } else Under("Stop sharing") { stopping = true }
                    wrong?.let { Say(it, bold = true) }
                }
            }
        }
        Close(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(top = 14.dp, end = 16.dp)) { over.close() }
    }
}

private fun standing(f: Family): String {
    val w = f.waiting
    return when (f.reach) {
        Reach.LOST -> "Somebody stopped sharing this move. Your boxes are still on this phone. Stop sharing here too, and make a new link if you want."
        Reach.FULL -> "The family service is full: new photos are not sent."
        Reach.WAITING -> if (w == 0) "No signal just now." else "No signal just now. ${if (w == 1) "One change waits" else "$w changes wait"} here and ${if (w == 1) "goes" else "go"} out by itself."
        else -> if (w == 0) "Everyone is up to date." else "Sending ${if (w == 1) "one change" else "$w changes"}…"
    }
}

private fun ago(t: Long): String {
    val min = (System.currentTimeMillis() - t) / 60_000
    return when { min < 70 -> "just now"; min < 60 * 24 -> "${min / 60} hours ago"; else -> DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date(t)) }
}

/** [text] as a QR code, black on white with nothing round it. */
@Composable
private fun Qr(text: String, modifier: Modifier) {
    val m = remember(text) { Encoder.encode(text, ErrorCorrectionLevel.M, mapOf(EncodeHintType.CHARACTER_SET to "ISO-8859-1")).matrix }
    Canvas(modifier.semantics { contentDescription = "The family’s link as a code" }) {
        val k = kotlin.math.floor(size.width / m.width); val o = kotlin.math.floor((size.width - k * m.width) / 2) // whole pixels: no lines between the squares
        for (y in 0 until m.height) for (x in 0 until m.width) if (m.get(x, y).toInt() == 1) drawRect(Color(0xFF121314), Offset(o + x * k, o + y * k), Size(k, k))
    }
}

/** On the first screen of all: the move may be on somebody else's phone already. */
@Composable
fun JoinInstead() {
    if (!LocalFamily.current.offered) return
    Row(Modifier.fillMaxWidth().paper().padding(14.dp, 11.dp), Arrangement.spacedBy(13.dp), Alignment.CenterVertically) {
        Icon(Icons.family, 32.dp)
        Say("Joining someone’s move? Open the link they sent you, or point your camera at the code on their phone.", Modifier.weight(1f), bold = true, size = 16.sp)
    }
}

/** A link was opened. */
@Composable
fun JoinScreen(store: Store, link: Link, onDone: () -> Unit) {
    val family = LocalFamily.current.family
    val scope = rememberCoroutineScope()
    val own = ownName()
    var name by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var wrong by remember { mutableStateOf<String?>(null) }
    val mine = store.move.things.size
    Box(Modifier.fillMaxSize().background(look.ground)) {
        Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState())) {
            HomeScene(Move().let { m -> (0..8).fold(m) { a, i -> a.withRoom("$i") } }, Modifier.fillMaxWidth().aspectRatio(400f / 230f))
            Column(Modifier.padding(16.dp, 22.dp, 16.dp, 90.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
                if (family.on) {
                    Head("This phone is in another move", size = 40.sp)
                    Say("It can be in one family’s move at a time. To join this one, stop sharing the other first: tap the people at the top of Pack.", size = 18.sp)
                    MainButton("Back to my move") { onDone() }
                } else {
                    Head("Join this move?", size = 44.sp)
                    Say("You will see every box the family packs, and they will see yours.", size = 18.sp)
                    if (mine > 0) Say("The ${if (mine == 1) "box" else "$mine boxes"} on this phone ${if (mine == 1) "comes" else "come"} along. If a number is taken already, the app gives that box a new one and tells you which to write over.", bold = true)
                    Head("What should the family call you?", Modifier.padding(top = 6.dp), 24.sp)
                    Field(name, { name = it.take(24) }, "Your name", hint = own)
                    MainButton(if (busy) "Fetching the boxes…" else "Join", on = !busy) {
                        busy = true; wrong = null
                        scope.launch {
                            try {
                                family.join(link, name.ifBlank { own })
                                store.say("You’re in. ${store.move.things.size.let { if (it == 1) "1 box" else "$it boxes" }} so far.")
                                onDone()
                            } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { wrong = why(e) } finally { busy = false }
                        }
                    }
                    wrong?.let { Say(it, bold = true) }
                    LineButton("Not now", Modifier.fillMaxWidth()) { onDone() }
                }
            }
        }
    }
}

/** Boxes whose number somebody else had used too. */
@Composable
fun Rewrite(move: Move, over: Over) {
    val k = move.things.count { it.was != null }
    if (k > 0) Waits(if (k == 1) "1 box needs another number written on it" else "$k boxes need another number written on them", question = false) { over.show("rewrite") }
}

/** One box after another whose number has to be written over. */
@Composable
fun RewriteScreen(store: Store, over: Over) {
    val t = store.move.things.filter { it.was != null }.minByOrNull { it.n }
    if (t == null) { LaunchedEffect(Unit) { over.close() }; return }
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            BigBox(store, t.photos, t.n, roomTint(store.move, t.to)) { Head("Write this over\nthe ${t.was}", size = 24.sp, color = look.card.ink) }
            Column(Modifier.padding(16.dp, 18.dp, 16.dp, 84.dp).navigationBarsPadding(), Arrangement.spacedBy(13.dp)) {
                Head("Two boxes were numbered ${t.was}")
                Say("Somebody else had used ${t.was} already. This one, for ${store.move.name(t.to)}, is ${t.n} now: cross out the ${t.was} and write ${t.n} on two sides.", size = 18.sp)
                if (t.words.isNotBlank()) Say("In it: ${t.words}", color = look.dim)
                MainButton("Done, it says ${t.n} now") { store.change("${t.n} is written on it") { m -> m.edit(t.n) { it.copy(was = null) } } }
            }
        }
        Close(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(12.dp)) { over.close() }
    }
}
