package app.housemove3

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.Canvas
import kotlin.math.min
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.layout.layout
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.inset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.animateFloatAsState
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
data class Look(val ground: Color, val ink: Color, val dim: Color, val line: Color, val soft: Color, val paper: Color, val card: Card, val night: Boolean)

private val Day = Look(Color.White, BLACK, Color(0xFF55585C), Color(0xFFD9DBDD), Color(0xFFEFF0F1), Color.White, Card(false), false)
private val Night = Look(Color(0xFF131416), Color(0xFFF4F4F2), Color(0xFFB0B3B7), Color(0xFF34373B), Color(0xFF1F2124), Color(0xFF26282C), Card(true), true)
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

/** A slip that asks for attention: something waits for an answer. */
@Composable
fun Waits(words: String, modifier: Modifier = Modifier, question: Boolean = true, onClick: () -> Unit) {
    val ink = look.ink
    Row(modifier.fillMaxWidth().springy(onClick = onClick).paper().heightIn(min = 58.dp).padding(start = 14.dp, end = 14.dp, top = 9.dp, bottom = 9.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Canvas(Modifier.size(24.dp, 32.dp)) { val k = size.height / 34f; scale(k, k, Offset.Zero) { line(if (question) "M6 9C7 2 20 2 20 10C20 16 13 16 12.500 22" else "M13.500 4C13.400 10 13 16 12.600 21", 4.8f, ink); dot(12.4f, 30f, 3f, ink) } }
        Say(words, Modifier.weight(1f), bold = true); Icon(Icons.next, 22.dp)
    }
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
    Box(modifier.background(look.card.inside), Alignment.Center) {
        if (p != null) Image(p, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    }
}

/** Gives a little under the finger. */
@Composable
fun Modifier.springy(words: String? = null, on: Boolean? = null, onClick: () -> Unit): Modifier {
    val touch = remember { MutableInteractionSource() }
    val down by touch.collectIsPressedAsState()
    val k by animateFloatAsState(if (down) .93f else 1f, spring(dampingRatio = .5f, stiffness = 900f), label = "press")
    return graphicsLayer { scaleX = k; scaleY = k }.clickable(touch, null, role = Role.Button, onClick = onClick)
        .then(if (words == null && on == null) Modifier else Modifier.semantics { words?.let { contentDescription = it }; on?.let { selected = it } })
}

/** Puts what it is on at these parts of the space it is given: .1 from the left, .2 from the top... */
fun Modifier.at(l: Float, t: Float, r: Float, b: Float) = layout { m, c ->
    val w = c.maxWidth; val h = c.maxHeight
    val p = m.measure(Constraints.fixed(((r - l) * w).toInt().coerceAtLeast(0), ((b - t) * h).toInt().coerceAtLeast(0)))
    layout(w, h) { p.place((l * w).toInt(), (t * h).toInt()) }
}

/** An open box seen from above, with the photo lying in it. */
@Composable
fun PhotoBox(store: Store, photo: String?, modifier: Modifier = Modifier) = Box(modifier) {
    val card = look.card
    Picture(store, photo, Modifier.fillMaxSize().at(.10f, .11f, .90f, .89f))
    Canvas(Modifier.fillMaxSize()) {
        val o = Rect(size.width * .10f, size.height * .11f, size.width * .90f, size.height * .89f)
        depth(o); flaps(Rect(Offset.Zero, size), o, card, 0f)
    }
}

/**
 * A thing on the wall, as the box it is. While it is at the old home it stands open with its photo in it, and its number
 * and room are on tape on the front flap. On the van and at the new home it is shut, with tape across.
 */
@Composable
fun Tile(store: Store, t: Thing, modifier: Modifier = Modifier, does: String = "", open: Boolean = t.at != At.VAN && t.at != At.NEW, onClick: () -> Unit) {
    val name = store.move.name(t.to)
    val tint = roomTint(store.move, t.to)
    val back = tint?.back ?: Color(0xFFF6F4EF)
    val front = tint?.front ?: BLACK
    val card = look.card
    Box(
        modifier.aspectRatio(1f).springy(onClick = onClick)
            .clearAndSetSemantics { role = Role.Button; onClick { onClick(); true }; contentDescription = listOf(does, "${t.n}, $name", t.words).filter { it.isNotBlank() }.joinToString(". ") },
    ) {
        if (open) {
            Picture(store, t.photos.firstOrNull(), Modifier.fillMaxSize().at(.09f, .08f, .91f, .67f))
            Canvas(Modifier.fillMaxSize()) {
                val o = Rect(size.width * .09f, size.height * .08f, size.width * .91f, size.height * .67f)
                depth(o); flaps(Rect(Offset.Zero, size), o, card, 0f)
                tape(Rect(size.width * .005f, size.height * .705f, size.width * .995f, size.height * .955f), back)
            }
            // The name takes the room the number leaves it.
            Label(t.n, name, front, Modifier.fillMaxSize().at(.005f, .705f, .995f, .955f))
        } else {
            Canvas(Modifier.fillMaxSize().padding(4.dp)) { shutBox(Rect(0f, 0f, size.width, size.height * .97f), card, t.n, tint, .50f, .36f) }
            Box(Modifier.fillMaxSize().at(.06f, .77f, .94f, .95f), Alignment.Center) { Text(name, color = card.ink, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = 14.dp.fixed, maxLines = 1, overflow = TextOverflow.Ellipsis, style = Tight) }
        }
    }
}

/** On a strip of tape: the number in marker, then the room, each as large as the strip lets it be. */
@Composable
private fun Label(n: Int, name: String, ink: Color, modifier: Modifier) = BoxWithConstraints(modifier) {
    val tall = maxHeight
    val high = tall * .68f
    val wide = with(LocalDensity.current) { marksWidth(n, high.toPx()).toDp() }
    Row(Modifier.fillMaxSize().padding(start = tall * .32f, end = tall * .16f), Arrangement.spacedBy(tall * .22f), Alignment.CenterVertically) {
        Canvas(Modifier.size(wide, high)) { marks(n, Offset(size.width / 2, size.height / 2), size.height, ink) }
        Text(name, Modifier.weight(1f), ink, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = (tall * .56f).coerceAtMost(22.dp).fixed, maxLines = 1, overflow = TextOverflow.Ellipsis, style = Tight)
    }
}

/** A closed box with its number, to tap as it goes past. [coming]: not there yet; [faded]: opened, or gone. */
@Composable
fun NumberKey(move: Move, t: Thing, words: String, modifier: Modifier = Modifier, faded: Boolean = false, coming: Boolean = false, on: Color = look.ink, onClick: () -> Unit) {
    val tint = roomTint(move, t.to)
    val card = look.card
    Canvas(modifier.springy(onClick = onClick).clearAndSetSemantics { role = Role.Button; onClick { onClick(); true }; contentDescription = words }) {
        val r = Rect(Offset.Zero, size)
        if (!faded && !coming) shutBox(r, card, t.n, tint) else {
            val w = 1.6.dp.toPx(); val c = on.copy(alpha = if (faded) .45f else .8f)
            if (coming) drawRoundRect(on.copy(alpha = .10f), cornerRadius = CornerRadius(size.minDimension * .08f))
            drawRoundRect(c, Offset(w / 2, w / 2), Size(size.width - w, size.height - w), CornerRadius(size.minDimension * .08f), Stroke(w, pathEffect = if (faded) null else PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))))
            marks(t.n, r.center, min(size.minDimension * .42f, size.width * .7f / marksWidth(t.n, 1f)), c)
            if (faded) drawLine(c, Offset(size.width * .16f, size.height * .72f), Offset(size.width * .84f, size.height * .28f), 2.4.dp.toPx(), StrokeCap.Round)
        }
    }
}

/** The one question, answered with a strip of the room's own tape. [on] is the present answer. */
@Composable
fun WhereTo(store: Store, on: String?, ask: Boolean = true, onPick: (String) -> Unit) {
    val move = store.move
    var adding by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    val add = { store.quietly { it.withRoom(name) }; name = ""; adding = false }
    Column(verticalArrangement = Arrangement.spacedBy(11.dp)) {
        move.rooms.chunked(2).forEachIndexed { row, pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                pair.forEachIndexed { i, r -> Strip(r.name, tintOf(r.color), on == r.id, row * 2 + i, Modifier.weight(1f)) { onPick(r.id) } }
                if (pair.size == 1) Box(Modifier.weight(1f).clip(Round).border(1.5.dp, look.line, Round).press { adding = !adding }.heightIn(min = 58.dp), Alignment.Center) { Head("Another room", size = 21.sp, color = look.dim) }
            }
        }
        if (move.rooms.size % 2 == 0) Say("Another room", Modifier.clip(Round).press { adding = !adding }.padding(horizontal = 4.dp, vertical = 10.dp), look.dim, bold = true)
        if (adding) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Field(name, { name = it }, "Name of the room", Modifier.weight(1f), "Name of the room", onDone = add)
            LineButton("Add", onClick = add)
        }
        Rest.entries.filter { ask || it != Rest.ASK }.chunked(3).forEach { three ->
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                three.forEach { r -> Slip(r.label, Icons.of(r), on == r.id, Modifier.weight(1f)) { onPick(r.id) } }
                repeat(3 - three.size) { Box(Modifier.weight(1f)) }
            }
        }
    }
}

/** A strip of tape with a room's name on it. */
@Composable
fun Strip(words: String, tint: Tint, on: Boolean, i: Int, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val ring by animateFloatAsState(if (on) 1f else 0f, tween(if (on) 420 else 120), label = "ring")
    val ink = look.ink
    Box(
        modifier.graphicsLayer { rotationZ = ((i * 37) % 5 - 2) * .34f }.springy(on = on, onClick = onClick)
            .drawWithContent { tape(Rect(Offset.Zero, size), tint.back); drawContent(); if (ring > 0f) inset(-6.dp.toPx(), -7.dp.toPx()) { ring(ink, 4.dp.toPx(), ring) } }
            .heightIn(min = 58.dp).padding(horizontal = 14.dp, vertical = 9.dp), Alignment.Center,
    ) { Text(words, color = tint.front, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = 24.sp, lineHeight = 25.sp, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis, style = Tight) }
}

/** A slip of paper, for the answers that are not rooms. */
@Composable
private fun Slip(words: String, icon: String, on: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val ring by animateFloatAsState(if (on) 1f else 0f, tween(if (on) 420 else 120), label = "ring")
    val ink = look.ink
    Column(
        modifier.springy(on = on, onClick = onClick).drawWithContent { drawContent(); if (ring > 0f) inset(-4.dp.toPx(), -5.dp.toPx()) { ring(ink, 3.6.dp.toPx(), ring) } }
            .paper().heightIn(min = 64.dp).padding(horizontal = 4.dp, vertical = 8.dp), Arrangement.spacedBy(3.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
    ) { Icon(icon, 23.dp); Text(words, color = look.ink, fontFamily = Heavy, fontWeight = FontWeight.Bold, fontSize = 18.sp, lineHeight = 19.sp, textAlign = TextAlign.Center, style = Tight) }
}

/** Paper lying on the ground: a clean edge and a soft shadow. */
@Composable
fun Modifier.paper(r: Dp = 5.dp): Modifier {
    val l = look
    return drawBehind {
        val c = CornerRadius(r.toPx())
        drawRoundRect(Color.Black.copy(alpha = if (l.night) .5f else .13f), Offset(0f, 2.5.dp.toPx()), size, c)
        drawRoundRect(l.paper, cornerRadius = c); drawRoundRect(l.line, cornerRadius = c, style = Stroke(1.dp.toPx()))
    }
}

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
    drawCircle(Brush.linearGradient(listOf(Color.White.copy(alpha = .30f), Color.Transparent), Offset.Zero, Offset(this.size.width, this.size.height)), r * .7f)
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
    const val family = "M6.500 9.500a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M3.500 19.500c0-7 12-7 12 0 M14.800 6.900a2.700 2.700 0 1 1 1.500 5 M17.200 14.300c2.300.6 3.600 2.500 3.600 5.200"
    const val car = "M3 16V12.500L5.500 7H18.500L21 12.500V16z M3 12.500H21 M5 18.500a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0 M16 18.500a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0"
    const val store = "M3 21V8l9-5 9 5v13 M7 21V11h10v10 M7 14.500h10 M7 18h10"
    const val ask = "M8 8.500C8.300 3.500 16.500 3.500 16.300 8.800C16.200 12.500 12.200 12.200 12.200 16 M12.200 20v.1"
    const val sell = "M3 12.500V4h8.500L21 13.500 13.500 21z M7.500 8v.1"
    const val give = "M4 9h16v4H4z M5.500 13v7.500h13V13 M12 9v11.500 M12 9C7 9 6 3.500 9 3.500S12 7 12 9C12 7 12 3.500 15 3.500S17 9 12 9"
    const val bin = "M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 11v6 M14 11v6"
    fun of(r: Rest) = when (r) { Rest.CAR -> car; Rest.STORE -> store; Rest.ASK -> ask; Rest.SELL -> sell; Rest.GIVE -> give; Rest.BIN -> bin }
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
