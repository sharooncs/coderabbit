package app.housemove3

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import java.io.File
import kotlinx.coroutines.delay

/** What to look at before the old door is locked. Shown once nothing is left to load. */
val LAST_LOOK = listOf(
    "Cupboards, loft, shed and balcony are empty", "Fridge, washing machine and dishwasher are empty",
    "Meters are photographed", "Windows shut, water and heating off", "Passports, medicine and chargers are with you", "Keys are handed over",
)

/** Moving day: numbers to tap as things go past. The numbers left are the things left. */
@Composable
fun MoveScreen(store: Store, over: Over, unloading: Boolean, onUnloading: (Boolean) -> Unit) {
    val move = store.move
    val feel = LocalHapticFeedback.current
    val view = LocalView.current
    // The screen stays on: the phone is by the door, and hands are full.
    DisposableEffect(Unit) { view.keepScreenOn = true; onDispose { view.keepScreenOn = false } }
    val all = move.moving()
    val home = all.filter { it.at == At.OLD }
    val van = all.filter { it.at == At.VAN }
    val there = all.count { it.at == At.NEW || it.at == At.OPEN }
    val left = if (unloading) van else home
    val total = if (unloading) van.size + there else all.size
    val few = left.size <= 6
    val wide = Modifier.fillMaxWidth()

    fun tap(t: Thing) {
        feel.performHapticFeedback(HapticFeedbackType.LongPress)
        if (unloading) {
            store.change("${t.n} is in: ${move.name(t.to)}") { m -> m.edit(t.n) { it.copy(at = At.NEW) } }
            over.show("sign", t.n)
        } else store.change("${t.n} is on the van") { m -> m.edit(t.n) { it.copy(at = At.VAN) } }
    }

    // Going from loading to unloading starts at the top again.
    val scroll = key(unloading) { rememberLazyGridState() }
    LazyVerticalGrid(
        if (few) GridCells.Adaptive(140.dp) else GridCells.Adaptive(58.dp), Modifier.fillMaxSize(), scroll, contentPadding = PaddingValues(16.dp, 14.dp, 16.dp, 96.dp),
        verticalArrangement = Arrangement.spacedBy(7.dp), horizontalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        item(key = "top", span = { GridItemSpan(maxLineSpan) }) {
            Column(wide.padding(bottom = 6.dp), Arrangement.spacedBy(16.dp)) {
                Choice(listOf("Onto the van" to !unloading, "Off the van" to unloading)) { onUnloading(it == 1) }
                Row(Modifier.semantics(mergeDescendants = true) { }, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                    Number(left.size, 108.dp)
                    Head(if (unloading) "still on\nthe van" else "still at the\nold home", size = 25.sp)
                }
                Box(wide.height(10.dp).clip(RoundedCornerShape(5.dp)).background(look.soft)) {
                    Box(Modifier.fillMaxHeight().fillMaxWidth(if (total == 0) 0f else (total - left.size).toFloat() / total).clip(RoundedCornerShape(5.dp)).background(look.ink))
                }
                if (!unloading) Undecided(move, over)
            }
        }
        items(left, key = { it.n }) { t ->
            if (few) Tile(store, t, does = if (unloading) "Take off the van" else "Load") { tap(t) }
            else NumberKey(move, t, "${t.n}, ${move.name(t.to)}", Modifier.aspectRatio(1f)) { tap(t) }
        }
        item(key = "under", span = { GridItemSpan(maxLineSpan) }) {
            Column(wide.padding(top = 6.dp), Arrangement.spacedBy(12.dp)) {
                when {
                    left.isNotEmpty() -> Say(if (unloading) "Tap a number at the door to see its room." else "Tap a number as it goes past you.", color = look.dim)
                    all.isEmpty() -> Panel("Nothing to load yet", "Photograph a box under Pack, and its number shows here.")
                    unloading && there == 0 -> Panel("The van is empty", "Numbers show here once they are tapped onto the van.")
                    unloading -> Panel(if (home.isEmpty()) "Everything is in" else "The van is empty", if (home.isEmpty()) "Open the boxes when you need them. Find knows where everything is." else "${home.size} still at the old home for the next trip.")
                    else -> {
                        val rest = move.stillHere()
                        if (rest.isEmpty()) Panel("Nothing left behind", "Walk each room once more. Anything you find gets a photo and a number.")
                        else {
                            Panel("The van has everything it takes", if (rest.size == 1) "One thing is still in the house, and not for the van. Tap it to say what happens to it." else "${rest.size} things are still in the house, and not for the van. Tap one to say what happens to it.")
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                rest.forEach { t ->
                                    Row(Modifier.clip(Round).border(1.5.dp, look.ink, Round).press("${t.n}, ${move.name(t.to)}, still here") { over.show("thing", t.n) }.heightIn(min = 50.dp).padding(horizontal = 14.dp), Arrangement.spacedBy(9.dp), Alignment.CenterVertically) {
                                        Number(t.n, 25.dp); Say(move.name(t.to), bold = true)
                                    }
                                }
                            }
                        }
                        Head("Before you lock the door", Modifier.padding(top = 8.dp), 26.sp)
                        LAST_LOOK.forEach { line ->
                            val on = line in move.checks
                            Row(
                                wide.clip(Round).press { store.quietly { it.copy(checks = if (on) it.checks - line else it.checks + line) } }
                                    .semantics { stateDescription = if (on) "Done" else "Not done" }.heightIn(min = 54.dp),
                                Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
                            ) {
                                Box(Modifier.size(32.dp).clip(RoundedCornerShape(9.dp)).background(if (on) look.ink else look.ground).border(2.dp, look.ink, RoundedCornerShape(9.dp)), Alignment.Center) {
                                    if (on) Icon(Icons.tick, 22.dp, look.ground)
                                }
                                Say(line, Modifier.weight(1f), if (on) look.dim else look.ink)
                            }
                        }
                    }
                }
                if (!unloading && van.isNotEmpty()) {
                    Head("On the van", Modifier.padding(top = 10.dp), 25.sp)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                        van.forEach { t ->
                            NumberKey(move, t, "Put ${t.n} back", Modifier.height(48.dp).widthIn(min = 48.dp).padding(0.dp), 23.dp) {
                                store.change("${t.n} is back at the old home") { m -> m.edit(t.n) { it.copy(at = At.OLD) } }
                            }
                        }
                    }
                    Say("Tap one to put it back.", color = look.dim)
                }
            }
        }
    }
}

@Composable
private fun Panel(head: String, words: String) = Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(look.soft).padding(20.dp), Arrangement.spacedBy(8.dp)) {
    Head(head, size = 31.sp); Say(words)
}

/** The phone as the sign on the door. */
@Composable
fun SignScreen(store: Store, over: Over) {
    val t = store.move.get(over.n)
    if (t == null) { LaunchedEffect(Unit) { over.close() }; return }
    LaunchedEffect(over.n) { delay(3_500); over.close() }
    val tint = roomTint(store.move, t.to) ?: Tint(look.ground, look.ink)
    Column(
        Modifier.fillMaxSize().background(tint.back).press("${t.n}, ${store.move.name(t.to)}. Tap for the next one") { over.close() }.padding(20.dp),
        Arrangement.Center, Alignment.CenterHorizontally,
    ) {
        Number(t.n, if (t.n > 99) 190.dp else 250.dp, tint.front)
        Head(store.move.name(t.to), Modifier.padding(top = 22.dp), 60.dp.fixed, tint.front, align = TextAlign.Center)
        Say("Tap for the next one", Modifier.padding(top = 22.dp, bottom = 70.dp), tint.front, bold = true)
    }
}

/** One thing after another that nobody has decided on yet. */
@Composable
fun AskScreen(store: Store, over: Over) {
    val context = LocalContext.current
    val move = store.move
    val t = move.undecided().firstOrNull()
    if (t == null) { LaunchedEffect(Unit) { over.close() }; return }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        PhotoTop(store, t, over)
        Column(Modifier.padding(16.dp, 16.dp, 16.dp, 84.dp).navigationBarsPadding(), Arrangement.spacedBy(12.dp)) {
            if (t.words.isNotBlank()) Say(t.words, size = 18.sp)
            Head("Where should this go?")
            LineButton("Ask someone: send them the photo", Modifier.fillMaxWidth()) {
                val words = "Where should number ${t.n} go?" + if (t.words.isBlank()) "" else " (${t.words})"
                val photo = t.photos.firstOrNull()?.let { store.photo(it).takeIf(File::exists) ?: store.small(it).takeIf(File::exists) }
                val send = Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_TEXT, words)
                if (photo != null) send.setType("image/jpeg").also { attach(context, it, photo, "number-${t.n}.jpg") } else send.setType("text/plain")
                runCatching { context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) }
            }
            WhereTo(store, null, ask = false) { to -> store.change("${t.n}: ${move.name(to)}") { it.send(t.n, to) } }
        }
    }
}

/** Puts [file] on [send] for another app to read, through the only folder this app shares. */
fun attach(context: android.content.Context, send: Intent, file: File, name: String) {
    val out = File(context.cacheDir, "out/$name").apply { parentFile?.mkdirs() }
    if (file != out) file.copyTo(out, overwrite = true)
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", out)
    send.putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = android.content.ClipData.newRawUri(null, uri)
}

@Composable
private fun PhotoTop(store: Store, t: Thing, over: Over) = Box {
    if (t.photos.size > 1) LazyRow(Modifier.fillMaxWidth().height(250.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        items(t.photos, key = { it }) { Picture(store, it, Modifier.fillParentMaxWidth(.88f).height(250.dp), full = true) }
    } else Picture(store, t.photos.firstOrNull(), Modifier.fillMaxWidth().height(250.dp), full = true)
    val tint = roomTint(store.move, t.to) ?: Tint(look.ink, look.ground)
    Row(Modifier.align(Alignment.BottomStart).clip(RoundedCornerShape(topEnd = 20.dp)).background(tint.back).padding(16.dp, 9.dp, 20.dp, 9.dp), Arrangement.spacedBy(13.dp), Alignment.CenterVertically) {
        Number(t.n, 68.dp, tint.front); Head(store.move.name(t.to), size = 25.sp, color = tint.front)
    }
    Close(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(12.dp)) { over.close() }
}

/** One thing: what is in it, where it is, where it goes. */
@Composable
fun ThingScreen(store: Store, over: Over) {
    val move = store.move
    val t = move.get(over.n)
    if (t == null) { LaunchedEffect(Unit) { over.close() }; return }
    var words by rememberSaveable(t.n) { mutableStateOf(t.words) }
    fun keep() { val w = words.trim(); store.quietly { m -> m.edit(t.n) { it.copy(words = w) } } }
    DisposableEffect(t.n) { onDispose { keep() } }
    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState())) {
        PhotoTop(store, t, over)
        Column(Modifier.padding(16.dp, 16.dp, 16.dp, 84.dp).navigationBarsPadding(), Arrangement.spacedBy(12.dp)) {
            WordsField(words, { words = it }, "What is in it", "What’s in it?", onDone = ::keep)
            if (!t.seen.isNullOrBlank()) Say("Search also finds what the phone saw: ${t.seen}", color = look.dim, size = 15.sp, lines = 3)
            Head("Where is it now?", Modifier.padding(top = 6.dp), 27.sp)
            val places = if (t.stays) listOf(At.OLD to "Still here", At.GONE to "Gone") else listOf(At.OLD to "Old home", At.VAN to "Van", At.NEW to (if (t.to == Rest.STORE.id) "Storage" else "New home"), At.OPEN to "Opened")
            Choice(places.map { it.second to (it.first == t.at) }, size = 18.sp) { i ->
                val at = places[i].first
                store.change("${t.n}: ${places[i].second.lowercase()}") { m -> m.edit(t.n) { it.copy(at = at) } }
            }
            Head("Where does it go?", Modifier.padding(top = 6.dp), 27.sp)
            WhereTo(store, t.to) { to -> store.change("${t.n}: ${move.name(to)}") { it.send(t.n, to) } }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Under("Add a photo") { keep(); over.show("camera", t.n) }
                Box(Modifier.weight(1f))
                Under("Remove ${t.n}") { over.close(); store.change("${t.n} removed") { m -> m.copy(things = m.things.filter { it.n != t.n }) } }
            }
        }
    }
}

/** "Where is the kettle?" */
@Composable
fun FindScreen(store: Store, over: Over, query: String, onQuery: (String) -> Unit) {
    val move = store.move
    val found = remember(move, query) { move.search(query) }
    LazyColumn(Modifier.fillMaxSize().imePadding(), contentPadding = PaddingValues(16.dp, 14.dp, 16.dp, 96.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item(key = "top") {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Head("Where is it?", size = 34.sp)
                Field(query, onQuery, "What are you looking for", hint = "kettle, passports, charger", done = ImeAction.Search) {
                    if (query.isNotEmpty()) Box(Modifier.size(50.dp).press("Clear") { onQuery("") }, Alignment.Center) { Icon(Icons.close, 22.dp) }
                }
            }
        }
        if (query.isNotBlank()) {
            if (found.isEmpty()) item(key = "none") { Panel("No box mentions that", "Try another word, or clear the search and look at the photos of the room it belongs to.") }
            items(found, key = { it.n }) { t ->
                Row(Modifier.fillMaxWidth().clip(Round).press { over.show("thing", t.n) }, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                    Picture(store, t.photos.firstOrNull(), Modifier.size(112.dp, 90.dp).clip(RoundedCornerShape(12.dp)))
                    Column(Modifier.weight(1f)) {
                        Head("${t.n}, ${move.name(t.to)}", size = 26.sp, lines = 2)
                        if (t.words.isNotBlank()) Say(t.words, size = 16.sp, lines = 2)
                        Say(t.whereabouts, color = look.dim, size = 16.sp)
                    }
                }
            }
        } else {
            if (move.things.isEmpty()) item(key = "empty") { Panel("Nothing to find yet", "Once boxes have photos, look for anything here by what was said, by room, or by number.") }
            val groups = move.rooms.map { it.id to it.name } + Rest.entries.map { it.id to it.label }
            items(groups.filter { (id, _) -> move.things.any { it.to == id } }, key = { it.first }) { (id, name) ->
                val here = move.things.filter { it.to == id }.sortedBy { it.n }
                val opened = here.count { it.at == At.OPEN }
                Column(Modifier.padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Head(name, Modifier.weight(1f), 25.sp)
                        if (opened > 0) Say(if (opened == here.size) "All opened" else "${here.size - opened} still closed", color = look.dim, size = 15.sp)
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                        here.forEach { t -> NumberKey(move, t, "${t.n}, $name", Modifier.height(48.dp).widthIn(min = 48.dp), 23.dp, faded = t.at == At.OPEN || t.at == At.GONE) { over.show("thing", t.n) } }
                    }
                }
            }
        }
    }
}
