package app.housemove3

import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.draw.drawBehind
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.clickable
import androidx.compose.foundation.Canvas
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Animatable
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
        GridCells.Adaptive(104.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(key = "top", span = { GridItemSpan(maxLineSpan) }) {
            Column(Modifier.padding(bottom = 5.dp), Arrangement.spacedBy(12.dp)) {
                Carton(move, over)
                if (move.waiting.isNotEmpty()) Waits(if (move.waiting.size == 1) "1 photo is waiting for a room" else "${move.waiting.size} photos are waiting for a room") { over.show("place") }
                Undecided(move, over)
                Rewrite(move, over)
                if (needsCopy(move, System.currentTimeMillis())) Waits("Save a copy, in case this phone gets lost", question = false) { over.show("more") }
            }
        }
        if (move.things.isEmpty()) item(key = "empty", span = { GridItemSpan(maxLineSpan) }) {
            HowItWorks()
        }
        items(move.things.sortedByDescending { it.n }, key = { it.id }) { t -> Tile(store, t, Modifier.animateItem()) { over.show("thing", t.n) } }
    }
}

/** The side of the next box, across the whole top of the screen, with its number on it. All of it is the button. */
@Composable
private fun Carton(move: Move, over: Over) {
    val card = look.card
    val n = move.next()
    val written = remember(n) { Animatable(0f) }
    LaunchedEffect(n) { written.animateTo(1f, tween(700, 180, LinearEasing)) }
    Box(Modifier.bleed(16.dp).fillMaxWidth().drawBehind { cartonSide(card, 16.dp.toPx()) }.padding(bottom = 16.dp)) {
        Column(
            Modifier.fillMaxWidth().clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { over.show("camera") }
                .semantics { contentDescription = "Photograph the next box, number $n" }.padding(start = 20.dp, end = 20.dp, top = statusTop + 14.dp, bottom = 20.dp),
        ) {
            Row(Modifier.heightIn(min = 50.dp), verticalAlignment = Alignment.CenterVertically) { Head("Our move", Modifier.weight(1f).padding(end = 120.dp), color = card.ink, lines = 1) }
            Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Canvas(Modifier.weight(1f).height(156.dp)) {
                    val high = minOf(size.height * .96f, size.width * .86f / marksWidth(n, 1f))
                    marks(n, Offset(marksWidth(n, high) / 2 + 6.dp.toPx(), size.height / 2), high, card.ink, written.value)
                }
                Shutter(92.dp, card.ink)
            }
            Row(Modifier.padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                Head("Photograph the next box", Modifier.weight(1f), 26.sp, card.ink)
                Canvas(Modifier.padding(start = 12.dp).size(98.dp, 30.dp)) { cartonPrint(0f, 0f, size.height * .92f, card.print.copy(alpha = .72f)) }
            }
        }
        val ink = card.ink
        Row(Modifier.align(Alignment.TopEnd).padding(top = statusTop + 14.dp, end = 16.dp), Arrangement.spacedBy(9.dp)) {
            FamilyButton(ink) { over.show("family") }
            Box(Modifier.size(50.dp).clip(CircleShape).border(2.dp, ink, CircleShape).press("More") { over.show("more") }, Alignment.Center) { Icon(Icons.more, 24.dp, ink) }
        }
    }
}

/** The three steps, drawn. */
@Composable
private fun HowItWorks() {
    val card = look.card
    Column(Modifier.padding(top = 6.dp), Arrangement.spacedBy(20.dp)) {
        Head("How it works", size = 30.sp)
        for ((i, words) in listOf("Fill a box and photograph it while it is open.", "Write its number big on two sides. Sofas and beds get one too, on a strip of tape.", "Tap the room it goes to.").withIndex()) {
            Row(Modifier.semantics(mergeDescendants = true) { }, Arrangement.spacedBy(18.dp), Alignment.CenterVertically) {
                Canvas(Modifier.size(104.dp, 88.dp)) {
                    val all = Rect(Offset.Zero, size)
                    when (i) {
                        0 -> { val o = Rect(size.width * .13f, size.height * .13f, size.width * .87f, size.height * .87f); drawRect(card.inside, o.topLeft, o.size); Things(o); depth(o); flaps(all, o, card, 0f) }
                        1 -> { drawRoundRect(card.face, cornerRadius = androidx.compose.ui.geometry.CornerRadius(6.dp.toPx())); ribs(all, card.shade.copy(alpha = .18f), 4.dp.toPx()); marks(1, all.center, size.height * .72f, card.ink) }
                        else -> { shutBox(Rect(6.dp.toPx(), 0f, size.width - 6.dp.toPx(), size.height * .96f), card, 1, tintOf(0)) }
                    }
                }
                Say(words, Modifier.weight(1f), size = 18.sp)
            }
        }
        Say("Already took photos with your camera? Tap the round button, then Photos from the phone.", color = look.dim)
    }
}

/** A kettle, a book and a mug, for the drawing of an open box. */
private fun DrawScope.Things(o: Rect) {
    val k = o.width / 100f
    translate(o.left, o.top) { scale(k, k, Offset.Zero) {
        rotate(-14f, Offset(30f, 34f)) { box(14f, 14f, 32f, 42f, Color(0xFFB9BEC4), 2f); box(14f, 14f, 6f, 42f, Color(0xFF8C9298)); box(24f, 22f, 16f, 9f, Color(0xFFF4F4F2)) }
        dot(70f, 30f, 17f, Color(0xFFF7F7F5)); dot(70f, 30f, 10.5f, Color(0xFFDADDDF)); rotate(9f, Offset(58f, 62f)) { box(42f, 50f, 30f, 27f, Color(0xFF2E3136), 5f); drawCircle(Color(0xFF2E3136), 9f, Offset(75f, 63f), style = androidx.compose.ui.graphics.drawscope.Stroke(4f)); box(46f, 53f, 5f, 21f, Color.White.copy(alpha = .16f), 2f) }
    } }
}

/** After eight things and two days, or twenty more things, since the last copy. Not in a family's move: the other phones have it all. */
fun needsCopy(move: Move, now: Long): Boolean =
    !move.shared && (move.things.size - move.copiedThings >= 20 || (move.things.size >= 8 && move.things.size != move.copiedThings && now - move.copied > 2 * 86_400_000L))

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
            Head(if (extra != null) "Another photo of ${extra.n}" else "Box ${store.move.next(store.move.waiting.size)}", Modifier.weight(1f), color = Color.White)
            Close { if (extra != null) over.show("thing", extra.n) else over.close() }
        }
        Box(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) {
            camera.Show(Modifier.fillMaxSize()) { snap = it }
            // The camera looks down into the box: its flaps fold open as it starts.
            val card = look.card
            val shut = remember { Animatable(1f) }
            LaunchedEffect(Unit) { shut.animateTo(0f, tween(620, 60, FastOutSlowInEasing)) }
            Canvas(Modifier.fillMaxSize()) {
                val m = 26.dp.toPx(); val o = Rect(m, m, size.width - m, size.height - m)
                flaps(Rect(Offset.Zero, size), o, card, shut.value)
            }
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

private data class Sealed(val n: Int, val tint: Tint?, val photo: String)

/** The number to write on the box, what is in it, and the one question. For the first photo that waits. */
@Composable
fun PlaceScreen(store: Store, over: Over) {
    val move = store.move
    // Just answered: its box is shut and taped before the next one, or the wall, comes.
    var sealed by remember { mutableStateOf<Sealed?>(null) }
    sealed?.let { s ->
        val done = remember(s) { Animatable(0f) }
        LaunchedEffect(s) { done.animateTo(1f, tween(1050, easing = LinearEasing)); if (store.move.waiting.isEmpty()) over.close(); sealed = null }
        Column(Modifier.fillMaxSize().background(look.ground)) {
            Box(Modifier.graphicsLayer { val go = ((done.value - .92f) / .08f).coerceIn(0f, 1f); scaleX = 1f - go * .4f; scaleY = scaleX; alpha = 1f - go }) { BigBox(store, listOf(s.photo), s.n, s.tint, done.value) { } }
        }
        return
    }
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
        sealed = Sealed(n, roomTint(move, to), photo)
        val thing = Thing(n, to, words = words.trim(), photos = listOf(photo))
        store.change(when {
            to == Rest.ASK.id -> "$n is waiting for an answer"
            to in Rest.stays -> "$n: ${move.name(to)}"
            else -> "$n goes to ${move.name(to)}"
        }) { it.copy(things = it.things + thing, waiting = it.waiting - photo) }
    }

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState())) {
            BigBox(store, listOf(photo), n, null, onNumber = { typed = if (typed == null) "$n" else null }) { Head("Write this on\ntwo sides", size = 24.sp, color = look.card.ink) }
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
        Close(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(12.dp)) { over.close() }
    }
}

/** A quiet button: words with a line under them. */
@Composable
fun Under(words: String, onClick: () -> Unit) = Box(Modifier.clip(Round).press(onClick = onClick).heightIn(min = 50.dp).padding(horizontal = 4.dp), Alignment.CenterStart) {
    androidx.compose.material3.Text(words, color = look.ink, fontFamily = Body, fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold, fontSize = 16.sp, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline)
}

/** A room as its poster, its name on the floor below: grey until the new home has it, then in its own colour. */
@Composable
private fun RoomCard(name: String, back: Color, front: Color, modifier: Modifier = Modifier, end: @Composable () -> Unit = {}) {
    val floor = remember(back) { Shades(back).dim }
    Column(modifier.clip(RoundedCornerShape(10.dp)).background(floor)) {
        Canvas(Modifier.fillMaxWidth().aspectRatio(400f / 250f)) { poster(name, back) }
        Row(Modifier.heightIn(min = 46.dp).padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) { Head(name, Modifier.weight(1f).padding(vertical = 6.dp), 22.sp, front, 2); end() }
    }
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
            if (first) JoinInstead()
            Say("Each room gets its own colour. You can change these at any time.", color = look.dim)
            move.rooms.chunked(2).forEach { pair ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    pair.forEach { r ->
                        val t = tintOf(r.color)
                        RoomCard(r.name, t.back, t.front, Modifier.weight(1f)) {
                            Box(Modifier.size(44.dp, 46.dp).clip(CircleShape).press("Rename ${r.name}") { sure = null; renaming = if (renaming == r.id) null else r.id }, Alignment.Center) { Icon(Icons.pencil, 20.dp, t.front) }
                            Box(Modifier.size(44.dp, 46.dp).clip(CircleShape).press("Remove ${r.name}") {
                                renaming = null
                                if (move.things.any { it.to == r.id } && sure != r.id) sure = r.id else { sure = null; store.change("${r.name} removed") { it.without(r) } }
                            }, Alignment.Center) { Icon(Icons.close, 20.dp, t.front) }
                        }
                    }
                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                }
                pair.firstOrNull { it.id == renaming }?.let { r ->
                    var name by rememberSaveable(r.id) { mutableStateOf(r.name) }
                    val save = {
                        val clean = name.trim().take(24)
                        if (clean.isNotEmpty() && move.rooms.none { it.id != r.id && it.name.equals(clean, true) }) store.change(null) { m -> m.copy(rooms = m.rooms.map { if (it.id == r.id) it.copy(name = clean) else it }) }
                        renaming = null
                    }
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                        Field(name, { name = it }, "New name for ${r.name}", Modifier.weight(1f), onDone = save)
                        LineButton("Save", onClick = save)
                    }
                }
                pair.firstOrNull { it.id == sure }?.let { r ->
                    val going = move.things.count { it.to == r.id }
                    if (going > 0) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                        Say("$going ${if (going == 1) "thing goes" else "things go"} to ${r.name}. Without the room, ${if (going == 1) "it waits" else "they wait"} for a new answer.", Modifier.weight(1f))
                        LineButton("Remove") { sure = null; store.change("${r.name} removed") { it.without(r) } }
                    }
                }
            }
            Head(if (move.rooms.isEmpty()) "Tap the ones it has" else "Add another", Modifier.padding(top = 10.dp), 24.sp)
            val left = IDEAS.filter { i -> move.rooms.none { it.name.equals(i, true) } }
            left.chunked(2).forEach { two ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    two.forEach { RoomCard(it, if (look.night) Color(0xFF474B52) else Color(0xFFC3C7CC), if (look.night) Color.White else Color(0xFF121314), Modifier.weight(1f).springy { add(it) }) }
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
