package app.housemove3

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/* The look is a door sign: black on white (white on black at night), heavy condensed letters. Colour means a room and
   nothing else, so a glance at a colour is always an answer to "where does it go?". */

val Heavy = FontFamily(Font(R.font.condensed_bold, FontWeight.Bold), Font(R.font.condensed_extrabold, FontWeight.ExtraBold))
val Body = FontFamily(Font(R.font.plain_medium, FontWeight.Medium), Font(R.font.plain_semibold, FontWeight.SemiBold))

@Immutable
data class Tint(val back: Color, val front: Color)

private val BLACK = Color(0xFF121314)
private val palette = listOf(
    Tint(Color(0xFFFFC72C), BLACK), Tint(Color(0xFFD43C23), Color.White), Tint(Color(0xFF1F5ED6), Color.White),
    Tint(Color(0xFFF58FC0), BLACK), Tint(Color(0xFF52C5DD), BLACK), Tint(Color(0xFF137A42), Color.White),
    Tint(Color(0xFF6B4CB8), Color.White), Tint(Color(0xFFF0822B), BLACK), Tint(Color(0xFF8A5A33), Color.White),
    Tint(Color(0xFFA9D648), BLACK), Tint(Color(0xFF0E6F78), Color.White), Tint(Color(0xFFB0246E), Color.White),
)
const val PALETTE_SIZE = 12

/** The colour of the room [to], or null for an answer that is not a room. */
fun roomTint(move: Move, to: String): Tint? = move.rooms.firstOrNull { it.id == to }?.let { palette[it.color.mod(PALETTE_SIZE)] }
fun tintOf(color: Int) = palette[color.mod(PALETTE_SIZE)]

@Immutable
data class Look(val ground: Color, val ink: Color, val dim: Color, val line: Color, val soft: Color)

private val Day = Look(Color.White, BLACK, Color(0xFF55585C), Color(0xFFD9DBDD), Color(0xFFF0F1F2))
private val Night = Look(Color(0xFF131416), Color(0xFFF4F4F2), Color(0xFFB0B3B7), Color(0xFF34373B), Color(0xFF1F2124))
val LocalLook = staticCompositionLocalOf { Day }
val look: Look @Composable get() = LocalLook.current

@Composable
fun Signs(content: @Composable () -> Unit) {
    val l = if (isSystemInDarkTheme()) Night else Day
    val scheme = if (isSystemInDarkTheme()) darkColorScheme(primary = l.ink, background = l.ground, surface = l.ground, onSurface = l.ink)
    else lightColorScheme(primary = l.ink, background = l.ground, surface = l.ground, onSurface = l.ink)
    MaterialTheme(colorScheme = scheme) { CompositionLocalProvider(LocalLook provides l, content = content) }
}

/** Letters the size of a sign: they stay as large as drawn whatever the phone's text size, being large already. */
val Dp.fixed: TextUnit @Composable get() = with(LocalDensity.current) { toSp() }

/** Letters set tight: no extra space between them, nor above and below a line. */
private val Tight = TextStyle(
    letterSpacing = 0.sp, platformStyle = PlatformTextStyle(includeFontPadding = false),
    lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.Both),
)

@Composable
fun Head(text: String, modifier: Modifier = Modifier, size: TextUnit = 32.sp, color: Color = look.ink, lines: Int = Int.MAX_VALUE, align: TextAlign? = null) = Text(
    text, modifier.semantics { heading() }, color, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = size, lineHeight = size * 1.06f,
    maxLines = lines, overflow = TextOverflow.Ellipsis, textAlign = align, style = Tight,
)

@Composable
fun Say(text: String, modifier: Modifier = Modifier, color: Color = look.ink, size: TextUnit = 17.sp, bold: Boolean = false, lines: Int = Int.MAX_VALUE, align: TextAlign? = null) = Text(
    text, modifier, color, fontFamily = Body, fontWeight = if (bold) FontWeight.SemiBold else FontWeight.Medium, fontSize = size, lineHeight = size * 1.36f,
    maxLines = lines, overflow = TextOverflow.Ellipsis, textAlign = align, style = Tight,
)

@Composable
fun Number(n: Int, size: Dp, color: Color = look.ink, modifier: Modifier = Modifier) = Text(
    "$n", modifier, color, fontFamily = Heavy, fontWeight = FontWeight.ExtraBold, fontSize = size.fixed, lineHeight = (size * .8f).fixed, maxLines = 1, style = Tight,
)

val Round = RoundedCornerShape(14.dp)

/** A button of our own shape: [words] is what a screen reader says, when what is drawn is not enough. */
fun Modifier.press(words: String? = null, on: Boolean? = null, onClick: () -> Unit): Modifier = this
    .clickable(role = Role.Button, onClick = onClick)
    .let { m -> if (words == null && on == null) m else m.semantics { words?.let { contentDescription = it }; on?.let { selected = it } } }

@Composable
fun MainButton(words: String, modifier: Modifier = Modifier, on: Boolean = true, onClick: () -> Unit) = Box(
    modifier.fillMaxWidth().clip(Round).background(if (on) look.ink else look.soft).then(if (on) Modifier.press(onClick = onClick) else Modifier)
        .heightIn(min = 58.dp).padding(horizontal = 18.dp, vertical = 10.dp), Alignment.Center,
) { Text(words, color = if (on) look.ground else look.dim, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = 23.sp, textAlign = TextAlign.Center) }

@Composable
fun LineButton(words: String, modifier: Modifier = Modifier, onClick: () -> Unit) = Box(
    modifier.clip(Round).border(1.5.dp, look.ink, Round).press(onClick = onClick).heightIn(min = 50.dp).padding(horizontal = 16.dp, vertical = 9.dp), Alignment.Center,
) { Say(words, bold = true, align = TextAlign.Center) }

/** A line that asks for attention: something waits for an answer. */
@Composable
fun Waits(words: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val ink = look.ink
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).press(onClick = onClick)
            .drawOutline(ink).heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 10.dp),
        Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) { Say(words, Modifier.weight(1f), bold = true); Icon(Icons.next, 22.dp) }
}

private fun Modifier.drawOutline(color: Color) = drawBehind {
    val s = 1.5.dp.toPx()
    drawRoundRect(
        color, Offset(s / 2, s / 2), Size(size.width - s, size.height - s), CornerRadius(16.dp.toPx()),
        Stroke(s, pathEffect = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx()))),
    )
}

/** A field for words, with a microphone when the phone has one that listens. */
@Composable
fun Field(
    value: String, onValue: (String) -> Unit, words: String, modifier: Modifier = Modifier, hint: String = "", number: Boolean = false,
    done: ImeAction = ImeAction.Done, onDone: () -> Unit = {}, end: @Composable () -> Unit = {},
) {
    BasicTextField(
        value, onValue, modifier.fillMaxWidth().semantics { contentDescription = words }, singleLine = number || done == ImeAction.Search,
        textStyle = TextStyle(look.ink, 18.sp, FontWeight.Medium, fontFamily = Body), cursorBrush = SolidColor(look.ink), maxLines = 4,
        keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences, keyboardType = if (number) KeyboardType.Number else KeyboardType.Text, imeAction = done),
        keyboardActions = KeyboardActions { defaultKeyboardAction(done); onDone() },
        decorationBox = { inner ->
            Row(
                Modifier.clip(Round).background(look.ground).border(1.5.dp, look.ink, Round).heightIn(min = 54.dp).padding(start = 14.dp, end = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.weight(1f).padding(vertical = 10.dp)) { if (value.isEmpty()) Say(hint, color = look.dim, size = 18.sp); inner() }
                end()
            }
        },
    )
}

/** The picture [name], filling its place; a plain ground until it is there. */
@Composable
fun Picture(store: Store, name: String?, modifier: Modifier = Modifier, full: Boolean = false) {
    val p = photoOf(store, name, full)
    Box(modifier.background(look.soft), Alignment.Center) {
        if (p != null) Image(p, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) else if (name == null) Icon(Icons.pack, 34.dp, look.dim)
    }
}

/** A thing on the wall: its photo, its number, its room. */
@Composable
fun Tile(store: Store, t: Thing, modifier: Modifier = Modifier, does: String = "", onClick: () -> Unit) {
    val name = store.move.name(t.to)
    val tint = roomTint(store.move, t.to) ?: Tint(look.ground, look.ink)
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier.aspectRatio(1f).clip(shape).border(1.dp, look.line, shape).clickable(role = Role.Button, onClick = onClick)
            .clearAndSetSemantics { role = Role.Button; contentDescription = listOf(does, "${t.n}, $name", t.words).filter { it.isNotBlank() }.joinToString(". ") },
    ) {
        Picture(store, t.photos.firstOrNull(), Modifier.fillMaxWidth().weight(1f))
        Row(Modifier.fillMaxWidth().background(tint.back).padding(horizontal = 7.dp, vertical = 3.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Number(t.n, 23.dp, tint.front)
            Text(name, Modifier.weight(1f), tint.front, fontFamily = Body, fontWeight = FontWeight.SemiBold, fontSize = 13.dp.fixed, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** A number on its room's colour, to tap as the thing goes past. */
@Composable
fun NumberKey(move: Move, t: Thing, words: String, modifier: Modifier = Modifier, size: Dp = 34.dp, faded: Boolean = false, onClick: () -> Unit) {
    val tint = roomTint(move, t.to)
    val shape = RoundedCornerShape(12.dp)
    Box(
        modifier.clip(shape).background(if (faded) look.ground else tint?.back ?: look.ground)
            .border(1.5.dp, if (faded) look.line else if (tint == null) look.ink else Color.Transparent, shape)
            .clickable(role = Role.Button, onClick = onClick).clearAndSetSemantics { role = Role.Button; contentDescription = words },
        Alignment.Center,
    ) { Number(t.n, size, if (faded) look.dim else tint?.front ?: look.ink) }
}

/** The one question. [on] is the present answer. A room that is missing is added on the spot. */
@Composable
fun WhereTo(store: Store, on: String?, ask: Boolean = true, onPick: (String) -> Unit) {
    val move = store.move
    var adding by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    val add = { store.quietly { it.withRoom(name) }; name = ""; adding = false }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        move.rooms.chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pair.forEach { r ->
                    val t = tintOf(r.color)
                    Answer(r.name, t.back, t.front, t.back, on == r.id, 60.dp, 23.sp, Modifier.weight(1f)) { onPick(r.id) }
                }
                if (pair.size == 1) Answer("Another room", look.ground, look.dim, look.line, false, 60.dp, 21.sp, Modifier.weight(1f)) { adding = !adding }
            }
        }
        if (move.rooms.size % 2 == 0) Say("Another room", Modifier.clip(Round).press { adding = !adding }.padding(horizontal = 4.dp, vertical = 12.dp), look.dim, bold = true)
        if (adding) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Field(name, { name = it }, "Name of the room", Modifier.weight(1f), "Name of the room", onDone = add)
            LineButton("Add", onClick = add)
        }
        Rest.entries.filter { ask || it != Rest.ASK }.chunked(3).forEach { three ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                three.forEach { r -> Answer(r.label, look.ground, look.ink, look.ink, on == r.id, 52.dp, 20.sp, Modifier.weight(1f)) { onPick(r.id) } }
                repeat(3 - three.size) { Box(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun Answer(words: String, back: Color, front: Color, edge: Color, on: Boolean, high: Dp, size: TextUnit, modifier: Modifier, onClick: () -> Unit) = Box(
    modifier.then(if (on) Modifier.border(4.dp, look.ink, RoundedCornerShape(19.dp)).padding(7.dp) else Modifier)
        .clip(Round).background(back).border(1.5.dp, edge, Round).press(on = on, onClick = onClick).heightIn(min = high).padding(horizontal = 12.dp, vertical = 8.dp),
    Alignment.Center,
) { Text(words, color = front, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = size, lineHeight = size * 1.05f, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis) }

/** Two or more choices side by side, one of them on. Four become two rows when the phone's text is large. */
@Composable
fun Choice(options: List<Pair<String, Boolean>>, modifier: Modifier = Modifier, size: TextUnit = 21.sp, onPick: (Int) -> Unit) {
    val across = if (options.size > 2 && LocalDensity.current.fontScale > 1.15f) 2 else options.size
    Column(modifier.fillMaxWidth().clip(Round).border(1.5.dp, look.ink, Round)) {
        options.withIndex().chunked(across).forEachIndexed { row, some ->
            if (row > 0) Box(Modifier.fillMaxWidth().height(1.5.dp).background(look.ink))
            Row(Modifier.height(IntrinsicSize.Min)) {
                some.forEachIndexed { i, (at, option) ->
                    val (words, on) = option
                    if (i > 0) Box(Modifier.width(1.5.dp).fillMaxHeight().background(look.ink))
                    Box(Modifier.weight(1f).fillMaxHeight().background(if (on) look.ink else Color.Transparent).press(on = on) { onPick(at) }.heightIn(min = 54.dp).padding(horizontal = 4.dp, vertical = 6.dp), Alignment.Center) {
                        Text(words, color = if (on) look.ground else look.ink, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = size, lineHeight = size * 1.05f, textAlign = TextAlign.Center, style = Tight)
                    }
                }
            }
        }
    }
}

@Composable
fun Close(modifier: Modifier = Modifier, onClick: () -> Unit) = Box(
    modifier.size(50.dp).clip(CircleShape).background(look.ground).border(1.5.dp, look.ink, CircleShape).press("Close", onClick = onClick), Alignment.Center,
) { Icon(Icons.close, 24.dp) }

/** The round button that takes a photo. */
@Composable
fun Shutter(size: Dp, color: Color, modifier: Modifier = Modifier) = Canvas(modifier.size(size)) {
    val r = this.size.minDimension / 2
    drawCircle(color, r - 2.5.dp.toPx(), style = Stroke(5.dp.toPx()))
    drawCircle(color, r * .7f)
}

/** The few icons, as strokes on a 24 by 24 square. */
object Icons {
    const val pack = "M3 8l9-5 9 5v9l-9 5-9-5z M3 8l9 5 9-5 M12 13v9"
    const val move = "M2 6h12v11H2z M14 10h4l4 4v3h-8z M5 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M16 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0"
    const val find = "M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0 M15.5 15.5L21 21"
    const val close = "M5 5l14 14 M19 5L5 19"
    const val next = "M4 12h15 M13 6l6 6-6 6"
    const val mic = "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5.5 11a6.5 6.5 0 0 0 13 0 M12 17.5V21"
    const val more = "M4 7h16 M4 12h16 M4 17h16"
    const val tick = "M4 12.5l5.5 5.5L20 7"
    const val pencil = "M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"
}

@Composable
fun Icon(path: String, size: Dp, color: Color = look.ink, modifier: Modifier = Modifier) {
    val p = remember(path) { PathParser().parsePathString(path).toPath() }
    Canvas(modifier.size(size)) {
        val k = this.size.minDimension / 24f
        drawContext.transform.scale(k, k, Offset.Zero)
        drawPath(p, color, style = Stroke(2.2f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}
