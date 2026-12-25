package app.housemove3

import android.content.Intent
import android.net.Uri
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Everything so far, newest first, under the button for the next box. */
@Composable
fun PackScreen(store: Store, over: Over) {
    val move = store.move
    LazyVerticalGrid(
        GridCells.Adaptive(104.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 14.dp, 16.dp, 96.dp),
        verticalArrangement = Arrangement.spacedBy(7.dp), horizontalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        item(key = "top", span = { GridItemSpan(maxLineSpan) }) {
            Column(Modifier.padding(bottom = 5.dp), Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Head("Our move", Modifier.weight(1f))
                    Box(Modifier.size(50.dp).clip(CircleShape).border(1.5.dp, look.ink, CircleShape).press("More") { over.show("more") }, Alignment.Center) { Icon(Icons.more, 24.dp) }
                }
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(look.ink).press("Photograph the next box, number ${move.next()}") { over.show("camera") }
                        .padding(20.dp, 16.dp, 18.dp, 16.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Number(move.next(), if (move.next() > 999) 76.dp else 104.dp, look.ground)
                        Head("Photograph the next box", Modifier.padding(top = 10.dp), 25.sp, look.ground)
                    }
                    Shutter(78.dp, look.ground)
                }
                if (move.waiting.isNotEmpty()) Waits(if (move.waiting.size == 1) "1 photo is waiting for a room" else "${move.waiting.size} photos are waiting for a room") { over.show("place") }
                Undecided(move, over)
                if (needsCopy(move, System.currentTimeMillis())) Waits("Save a copy, in case this phone gets lost") { over.show("more") }
            }
        }
        if (move.things.isEmpty()) item(key = "empty", span = { GridItemSpan(maxLineSpan) }) {
            Column(Modifier.clip(RoundedCornerShape(20.dp)).background(look.soft).padding(20.dp), Arrangement.spacedBy(8.dp)) {
                Head("How it works", size = 27.sp)
                Say("Fill a box and photograph it while it is open. Write its number big on two sides. Tap the room it goes to.")
                Say("Sofas and beds get a number too: write it on a strip of tape.")
                Say("Already took photos with your camera? Tap the round button, then Photos from the phone.")
            }
        }
        items(move.things.sortedByDescending { it.n }, key = { it.n }) { t -> Tile(store, t) { over.show("thing", t.n) } }
    }
}

/** After eight things and two days, or twenty more things, since the last copy. */
fun needsCopy(move: Move, now: Long): Boolean =
    move.things.size - move.copiedThings >= 20 || (move.things.size >= 8 && move.things.size != move.copiedThings && now - move.copied > 2 * 86_400_000L)

@Composable
fun Undecided(move: Move, over: Over) {
    val k = move.undecided().size
    if (k > 0) Waits(if (k == 1) "1 is waiting for an answer: where does it go?" else "$k are waiting for an answer: where do they go?") { over.show("ask") }
}

/** The camera, for the next box, or for one more photo of thing [Over.n]. */
@Composable
fun CameraScreen(store: Store, camera: Viewfinder, over: Over) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val extra = store.move.get(over.n)
    var snap by remember { mutableStateOf<Snap?>(null) }
    var busy by remember { mutableStateOf(false) }

    fun use(names: List<String>, all: Int) {
        busy = false
        if (names.size < all) store.say(if (all == 1) "That picture could not be opened" else "${all - names.size} of the $all pictures could not be opened")
        if (names.isEmpty()) return
        if (extra != null) {
            store.change("Photo added to ${extra.n}") { m -> m.edit(extra.n) { it.copy(photos = it.photos + names) } }
            over.show("thing", extra.n)
        } else {
            store.quietly { it.copy(waiting = it.waiting + names) }
            over.show("place")
        }
    }

    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(60)) { uris: List<Uri> ->
        if (uris.isEmpty()) return@rememberLauncherForActivityResult
        busy = true
        scope.launch {
            val names = withContext(Dispatchers.IO) {
                // In the order they were taken, when every one of them says when that was.
                val dated = uris.map { u -> u to Photos.taken { context.contentResolver.openInputStream(u) } }
                val order = if (dated.all { it.second != null }) dated.sortedBy { it.second } else dated
                order.mapNotNull { (u, _) -> Photos.take(store) { context.contentResolver.openInputStream(u) } }
            }
            use(names, uris.size)
        }
    }

    Column(Modifier.fillMaxSize().background(Color(0xFF0C0C0D))) {
        Row(Modifier.statusBarsPadding().padding(20.dp, 14.dp, 14.dp, 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Head(if (extra != null) "Another photo of ${extra.n}" else "Box ${store.move.next() + store.move.waiting.size}", Modifier.weight(1f), color = Color.White)
            Close { if (extra != null) over.show("thing", extra.n) else over.close() }
        }
        Box(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) {
            camera.Show(Modifier.fillMaxSize()) { snap = it }
            if (busy) Say("One moment…", Modifier.clip(Round).background(Color.Black).padding(18.dp, 12.dp), Color.White, bold = true)
        }
        Row(Modifier.navigationBarsPadding().padding(12.dp, 18.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f).clip(Round).press { if (!busy) pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }.heightIn(min = 56.dp).padding(6.dp), Alignment.Center) {
                Say("Photos from the phone", color = Color.White, bold = true, align = TextAlign.Center)
            }
            val can = snap != null && !busy
            Box(Modifier.clip(CircleShape).press("Take the photo") {
                val take = snap
                if (take != null && !busy) {
                    busy = true
                    take { file ->
                        if (file == null) { busy = false; store.say("No photo was taken. Try again.") }
                        else scope.launch {
                            val name = withContext(Dispatchers.IO) { Photos.take(store) { file.inputStream() }.also { file.delete() } }
                            use(listOfNotNull(name), 1)
                        }
                    }
                }
            }) { Shutter(88.dp, if (can) Color.White else Color(0xFF6A6D71)) }
            Spacer(Modifier.weight(1f))
        }
    }
}

/** A field for what is in it, with the phone's own dictation. */
@Composable
fun WordsField(value: String, onValue: (String) -> Unit, words: String, hint: String, onDone: () -> Unit = {}) {
    val context = LocalContext.current
    val ask = remember { Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_PROMPT, "What is in it?") }
    val hears = remember { ask.resolveActivity(context.packageManager) != null }
    val listen = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val said = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim().orEmpty()
        if (said.isNotEmpty()) { onValue(listOf(value.trim(), said).filter { it.isNotEmpty() }.joinToString(", ")); onDone() }
    }
    Field(value, { onValue(it.take(300)) }, words, hint = hint, onDone = onDone) {
        if (hears) Box(Modifier.size(50.dp).clip(CircleShape).press("Say it") { runCatching { listen.launch(ask) } }, Alignment.Center) { Icon(Icons.mic, 26.dp) }
    }
}

/** The number to write on the box, what is in it, and the one question. For the first photo that waits. */
@Composable
fun PlaceScreen(store: Store, over: Over) {
    val move = store.move
    val photo = move.waiting.firstOrNull()
    if (photo == null) { LaunchedEffect(Unit) { over.close() }; return }
    val focus = LocalFocusManager.current
    var words by rememberSaveable(photo) { mutableStateOf("") }
    var typed by rememberSaveable(photo) { mutableStateOf<String?>(null) }
    val n = typed?.toIntOrNull() ?: move.next()
    val taken = typed != null && move.get(n) != null
    val bad = typed != null && (typed!!.toIntOrNull() == null || n !in 1..9999)

    fun put(to: String) {
        if (taken || bad) return
        focus.clearFocus()
        val thing = Thing(n, to, words = words.trim(), photos = listOf(photo))
        store.change(when {
            to == Rest.ASK.id -> "$n is waiting for an answer"
            to in Rest.stays -> "$n: ${move.name(to)}"
            else -> "$n goes to ${move.name(to)}"
        }) { it.copy(things = it.things + thing, waiting = it.waiting - photo) }
        if (store.move.waiting.isEmpty()) over.close()
    }

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState(), enabled = true)) {
        Box {
            Picture(store, photo, Modifier.fillMaxWidth().height(250.dp), full = true)
            Row(
                Modifier.align(Alignment.BottomStart).clip(RoundedCornerShape(topEnd = 20.dp)).background(look.ink)
                    .press("Number $n. Tap to use another number") { typed = if (typed == null) "$n" else null }.padding(16.dp, 9.dp, 20.dp, 9.dp),
                Arrangement.spacedBy(13.dp), Alignment.CenterVertically,
            ) { Number(n, 68.dp, look.ground); Head("Write this on\ntwo sides", size = 22.sp, color = look.ground) }
            Close(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(12.dp)) { over.close() }
        }
        Column(Modifier.padding(16.dp, 16.dp, 16.dp, 20.dp).navigationBarsPadding(), Arrangement.spacedBy(12.dp)) {
            if (move.waiting.size > 1) Say("${move.waiting.size - 1} more after this one", color = look.dim)
            if (typed != null) {
                Say("The number already on it", bold = true)
                Field(typed!!, { t -> typed = t.filter(Char::isDigit).take(4) }, "Number on the box", number = true)
                if (taken) Say("$n is taken. Type another number.", bold = true)
            }
            WordsField(words, { words = it }, "What is in it", "What’s in it? Say it, type it, or skip it")
            Head("Where does it go?", Modifier.padding(top = 4.dp))
            WhereTo(store, null, onPick = ::put)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Under(if (typed == null) "It has another number" else "Use the next number") { typed = if (typed == null) "" else null }
                Spacer(Modifier.weight(1f))
                Under("Throw photo away") { store.change("Photo thrown away") { it.copy(waiting = it.waiting - photo) }; if (store.move.waiting.isEmpty()) over.close() }
            }
        }
    }
}

/** A quiet button: words with a line under them. */
@Composable
fun Under(words: String, onClick: () -> Unit) = Box(Modifier.clip(Round).press(onClick = onClick).heightIn(min = 50.dp).padding(horizontal = 4.dp), Alignment.CenterStart) {
    androidx.compose.material3.Text(words, color = look.ink, fontFamily = Body, fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold, fontSize = 16.sp, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline)
}

private val IDEAS = listOf("Kitchen", "Living room", "Bedroom", "Bathroom", "Kids’ room", "Hall", "Study", "Garage", "Dining room", "Guest room", "Laundry", "Balcony", "Garden", "Loft", "Storeroom")

/** The rooms of the new home: at the first start, and later from More. */
@Composable
fun RoomsScreen(store: Store, first: Boolean, onDone: () -> Unit) {
    val move = store.move
    var mine by rememberSaveable { mutableStateOf("") }
    var renaming by rememberSaveable { mutableStateOf<String?>(null) }
    var sure by rememberSaveable { mutableStateOf<String?>(null) }
    val add = { name: String -> store.change(null) { it.withRoom(name) } }
    Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Vertical))) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                Head("Which rooms does the new home have?", Modifier.weight(1f).padding(top = 4.dp), 36.sp)
                if (!first) Close(onClick = onDone)
            }
            Say("Each room gets its own colour. You can change these at any time.", color = look.dim)
            move.rooms.forEach { r ->
                val t = tintOf(r.color)
                val going = move.things.count { it.to == r.id }
                if (renaming == r.id) {
                    var name by rememberSaveable(r.id) { mutableStateOf(r.name) }
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                        val save = {
                            val clean = name.trim().take(24)
                            if (clean.isNotEmpty() && move.rooms.none { it.id != r.id && it.name.equals(clean, true) }) store.change(null) { m -> m.copy(rooms = m.rooms.map { if (it.id == r.id) it.copy(name = clean) else it }) }
                            renaming = null
                        }
                        Field(name, { name = it }, "New name for ${r.name}", Modifier.weight(1f), onDone = save)
                        LineButton("Save", onClick = save)
                    }
                } else Row(Modifier.fillMaxWidth().clip(Round).background(t.back).heightIn(min = 56.dp).padding(start = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Head(r.name, Modifier.weight(1f), 24.sp, t.front, 1)
                    Box(Modifier.size(52.dp).clip(CircleShape).press("Rename ${r.name}") { renaming = r.id }, Alignment.Center) { Icon(Icons.pencil, 22.dp, t.front) }
                    Box(Modifier.size(52.dp).clip(CircleShape).press("Remove ${r.name}") { if (going > 0 && sure != r.id) sure = r.id else { sure = null; store.change("${r.name} removed") { it.without(r) } } }, Alignment.Center) { Icon(Icons.close, 22.dp, t.front) }
                }
                if (sure == r.id && going > 0) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Say("$going ${if (going == 1) "thing goes" else "things go"} here. Without the room, ${if (going == 1) "it waits" else "they wait"} for a new answer.", Modifier.weight(1f))
                    LineButton("Remove") { sure = null; store.change("${r.name} removed") { it.without(r) } }
                }
            }
            Head(if (move.rooms.isEmpty()) "Tap the ones it has" else "Add another", Modifier.padding(top = 10.dp), 24.sp)
            val left = IDEAS.filter { i -> move.rooms.none { it.name.equals(i, true) } }
            left.chunked(2).forEach { two ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    two.forEach { LineButton(it, Modifier.weight(1f)) { add(it) } }
                    if (two.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                val go = { if (mine.isNotBlank()) { add(mine); mine = "" } }
                Field(mine, { mine = it }, "Another room", Modifier.weight(1f), "Another name", onDone = go)
                LineButton("Add", onClick = go)
            }
        }
        Box(Modifier.padding(16.dp, 8.dp, 16.dp, 14.dp)) {
            MainButton(if (first) (if (move.rooms.isEmpty()) "Pick a room to begin" else "Start packing") else "Done", on = move.rooms.isNotEmpty(), onClick = onDone)
        }
    }
}
