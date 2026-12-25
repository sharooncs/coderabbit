package app.housemove3

import androidx.compose.ui.draw.drawBehind
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.Canvas
import android.content.ActivityNotFoundException
import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.res.ResourcesCompat
import java.io.File
import java.text.DateFormat
import java.time.LocalDate
import java.util.Date
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The rooms, the list to print or send, and the saved copy. */
@Composable
fun MoreScreen(store: Store, over: Over) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val move = store.move
    var busy by remember { mutableStateOf(false) }
    var sure by rememberSaveable { mutableStateOf(false) }

    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/zip")) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        busy = true
        scope.launch {
            val m = store.move
            val ok = withContext(Dispatchers.IO) { runCatching { (context.contentResolver.openOutputStream(uri, "w") ?: error("closed")).use { Copies.write(store, m, it) } }.isSuccess }
            busy = false
            if (ok) store.quietly { it.copy(copied = System.currentTimeMillis(), copiedThings = m.things.size) }
            store.say(if (ok) "Copy saved, with ${m.things.size} numbers and their photos" else "The copy was not saved. Try another place.")
        }
    }
    val open = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        busy = true
        scope.launch {
            val found = withContext(Dispatchers.IO) { runCatching { context.contentResolver.openInputStream(uri)?.use { Copies.read(store, it) } }.getOrNull() }
            busy = false
            if (found == null) store.say("That file is not a HouseMove 3 copy")
            else { over.close(); store.change("Copy opened: ${found.things.size} numbers") { found.copy(started = true) } }
        }
    }

    fun send(movers: Boolean) {
        busy = true
        scope.launch {
            val file = withContext(Dispatchers.IO) {
                runCatching {
                    val heavy = ResourcesCompat.getFont(context, R.font.condensed_bold)!!
                    val body = ResourcesCompat.getFont(context, R.font.plain_medium)!!
                    File(context.cacheDir, if (movers) "out/HouseMove which room.pdf" else "out/HouseMove list.pdf").also { Paper(store, heavy, body).write(store.move, movers, it) }
                }.getOrNull()
            }
            busy = false
            if (file == null) return@launch store.say("The list could not be made. Free some space and try again.")
            val intent = Intent(Intent.ACTION_SEND).setType("application/pdf")
            attach(context, intent, file, file.name)
            try { context.startActivity(Intent.createChooser(intent, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) } catch (_: ActivityNotFoundException) { store.say("No app on this phone can take a PDF") }
        }
    }

    val card = look.card
    Box(Modifier.fillMaxSize()) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
      Box(Modifier.fillMaxWidth().drawBehind { cartonSide(card, 14.dp.toPx()) }.padding(start = 20.dp, end = 16.dp, top = statusTop + 14.dp, bottom = 36.dp)) {
        Column(Modifier.padding(end = 60.dp), Arrangement.spacedBy(14.dp)) {
            Head("More", size = 44.sp, color = card.ink)
            Canvas(Modifier.size(120.dp, 36.dp)) { cartonPrint(0f, 0f, size.height * .94f, card.print.copy(alpha = .75f)) }
        }
      }
      Column(Modifier.padding(16.dp, 8.dp, 16.dp, 90.dp).navigationBarsPadding(), Arrangement.spacedBy(12.dp)) {
        if (busy) Say("One moment…", bold = true)
        if (LocalFamily.current.offered) Line("Family", if (LocalFamily.current.family.on) "The link, and whose phones are in the move." else "Pack together: one link, no accounts.") { over.show("family") }
        Line("Rooms of the new home", "Add, rename or remove. ${move.rooms.size} now.") { over.show("rooms") }
        if (move.things.isNotEmpty()) {
            Line("List for the movers", "Numbers and rooms only, to print or send. It does not say what is inside.") { if (!busy) send(true) }
            Line("List with photos, for you", "Everything, with photos and words. Keep it for the insurance.") { if (!busy) send(false) }
            Line("Save a copy", if (move.copied == 0L) "One file with everything, to keep in Drive or on a computer, in case this phone gets lost." else "Last saved ${DateFormat.getDateInstance(DateFormat.LONG).format(Date(move.copied))}, with ${move.copiedThings} numbers.") {
                if (!busy) runCatching { save.launch("HouseMove copy ${LocalDate.now()}.zip") }.onFailure { store.say("This phone has nowhere to save files") }
            }
        }
        // In a family's move a copy would take the place of everybody's boxes, not only these.
        if (!move.shared) Line("Open a saved copy", if (move.things.isEmpty()) "From another phone, or from before." else "It takes the place of the ${move.things.size} numbers on this phone.") {
            if (busy) return@Line
            if (move.things.isNotEmpty() && !sure) sure = true else { sure = false; runCatching { open.launch(arrayOf("application/zip", "application/octet-stream", "application/x-zip-compressed")) } }
        }
        if (sure) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Say("The list on this phone will be replaced. Save a copy of it first if you want to keep it.", bold = true)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LineButton("Replace it", Modifier.weight(1f)) { sure = false; runCatching { open.launch(arrayOf("application/zip", "application/octet-stream", "application/x-zip-compressed")) } }
                LineButton("Keep this one", Modifier.weight(1f)) { sure = false }
            }
        }
        Say("HouseMove ${BuildConfig.VERSION_NAME}. ${if (move.shared) "Boxes and photos are locked on this phone before they go to your family. Only phones with the link can open them." else "Your photos and lists stay on this phone until you share them."}", Modifier.padding(top = 10.dp), look.dim, 15.sp)
      }
    }
    Close(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(top = 14.dp, end = 16.dp)) { over.close() }
    }
}

@Composable
private fun Line(head: String, words: String, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().springy(onClick = onClick).paper().heightIn(min = 72.dp).padding(16.dp, 13.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) { Head(head, size = 25.sp); Say(words, color = look.dim, size = 16.sp) }
    Icon(Icons.next, 22.dp)
}
