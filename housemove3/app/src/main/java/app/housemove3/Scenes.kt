package app.housemove3

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.sin
import kotlinx.coroutines.launch

private val SIDE = 24.dp
private val LID = 30.dp
private val INSIDE = 236.dp
private val FRONT = 92.dp

/** How far the status bar reaches down, for what is drawn beneath it. */
val statusTop: Dp @Composable get() = WindowInsets.safeDrawing.asPaddingValues().calculateTopPadding()

/**
 * The box at the top of a screen, seen from above, as wide as the phone: the photos lie in it and its number is written on
 * the front flap. As [seal] goes from 0 to 1 the flaps fold in, tape runs across and the number is written on the tape.
 */
@Composable
fun BigBox(store: Store, photos: List<String>, n: Int, tint: Tint?, seal: Float = 0f, onNumber: (() -> Unit)? = null, front: @Composable () -> Unit) {
    val top = statusTop + LID
    val card = look.card
    val fold = (seal / .46f).coerceIn(0f, 1f)
    val run = ((seal - .42f) / .30f).coerceIn(0f, 1f)
    val ink = ((seal - .70f) / .18f).coerceIn(0f, 1f)
    val written = remember(n) { Animatable(0f) }
    LaunchedEffect(n) { written.animateTo(1f, tween(620, 160, LinearEasing)) }
    Box(Modifier.fillMaxWidth().height(top + INSIDE + FRONT).background(look.soft)) {
        Box(Modifier.padding(start = SIDE, end = SIDE, top = top).fillMaxWidth().height(INSIDE).background(card.inside)) {
            if (photos.size > 1) HorizontalPager(rememberPagerState { photos.size }, Modifier.fillMaxSize(), key = { photos[it] }) { Picture(store, photos[it], Modifier.fillMaxSize(), full = true) }
            else Picture(store, photos.firstOrNull(), Modifier.fillMaxSize(), full = true)
        }
        Canvas(Modifier.fillMaxSize()) {
            val o = Rect(SIDE.toPx(), top.toPx(), size.width - SIDE.toPx(), (top + INSIDE).toPx())
            if (fold < .6f) depth(o)
            if (fold > .5f) drawRoundRect(Color.Black.copy(alpha = .22f * (fold - .5f) * 2), Offset(o.left + 3.dp.toPx(), o.top + 9.dp.toPx()), o.size, CornerRadius(4.dp.toPx()))
            flaps(Rect(0f, 0f, size.width, size.height), o, card, FastOutSlowInEasing.transform(fold))
            if (fold < .02f) ribs(Rect(o.left, o.bottom + 2, o.right, size.height), card.shade.copy(alpha = .16f), 5.dp.toPx())
            if (photos.size > 1 && seal == 0f) for (i in photos.indices) drawCircle(Color.White.copy(alpha = .9f), 3.dp.toPx(), Offset(o.center.x + (i - (photos.size - 1) / 2f) * 12.dp.toPx(), o.bottom - 12.dp.toPx()))
            if (fold >= 1f) drawRect(Brush.linearGradient(listOf(Color.White.copy(alpha = .16f), Color.Transparent, Color.Black.copy(alpha = .16f)), o.topLeft, o.bottomRight), o.topLeft, o.size)
            if (run > 0f) {
                val h = 96.dp.toPx()
                val band = Rect(o.left - 10.dp.toPx(), o.center.y - h / 2, o.right + 10.dp.toPx(), o.center.y + h / 2)
                tape(band, tint?.back ?: Color(0xFFF6F4EF), run)
                marks(n, band.center, h * .72f, tint?.front ?: card.ink, ink)
            }
        }
        Row(
            Modifier.align(Alignment.BottomStart).fillMaxWidth().height(FRONT).padding(start = SIDE + 12.dp, end = SIDE).graphicsLayer { alpha = 1f - (seal * 9f).coerceIn(0f, 1f) }
                .then(if (onNumber != null) Modifier.press("Number $n. Tap to use another number", onClick = onNumber) else Modifier),
            Arrangement.spacedBy(16.dp), Alignment.CenterVertically,
        ) {
            val high = 58.dp
            Canvas(Modifier.size(with(LocalDensity.current) { marksWidth(n, high.toPx()).toDp() } + 6.dp, high + 6.dp)) { marks(n, Offset(size.width / 2, size.height / 2), high.toPx(), card.ink, written.value) }
            front()
        }
    }
}

/** The side of a big carton, the width of the phone: what the first screen is made of. */
fun DrawScope.cartonSide(card: Card, foot: Float) {
    val h = size.height - foot
    drawRect(Brush.verticalGradient(listOf(card.lit, card.face, card.face.mix(card.shade, .55f)), 0f, h), Offset.Zero, Size(size.width, h))
    ribs(Rect(0f, 0f, size.width, h), card.shade.copy(alpha = .15f), 5.5.dp.toPx())
    // Clear tape over the lid, down the front a little way, and the shade under the carton.
    drawRect(Brush.horizontalGradient(listOf(Color.White.copy(alpha = .26f), Color.White.copy(alpha = .13f), Color.White.copy(alpha = .22f)), size.width * .36f, size.width * .64f), Offset(size.width * .36f, 0f), Size(size.width * .28f, h * .30f))
    drawLine(Color.White.copy(alpha = .34f), Offset(size.width * .36f, h * .30f), Offset(size.width * .64f, h * .30f), 1.4.dp.toPx())
    drawRect(card.deep.copy(alpha = .55f), Offset(0f, h - 3.dp.toPx()), Size(size.width, 3.dp.toPx()))
    drawRect(Brush.verticalGradient(listOf(Color.Black.copy(alpha = .26f), Color.Transparent), h, size.height), Offset(0f, h), Size(size.width, foot))
}

// ---- the van -----------------------------------------------------------------------------------------------------

private const val HOLD_W = 236f
private const val HOLD_H = 104f

/**
 * The van with its side open and the boxes in it, in the colours of their rooms. A box that is loaded slides in and the
 * van dips under it; one that is unloaded slides out. When the last one is in ([away]) the side shuts and it drives off.
 */
@Composable
fun VanScene(move: Move, van: List<Thing>, room: Int, away: Boolean, modifier: Modifier = Modifier) {
    // In the order they were loaded, so that a box keeps its place.
    var order by remember { mutableStateOf(van.map { it.n }) }
    var moving by remember { mutableStateOf<Int?>(null) }
    var inwards by remember { mutableStateOf(true) }
    val slide = remember { Animatable(1f) }
    val dip = remember { Animatable(0f) }
    val shut = remember { Animatable(if (away) 1f else 0f) }
    val road = remember { Animatable(0f) }
    val now = van.map { it.n }
    LaunchedEffect(now) {
        val new = now.filter { it !in order }
        val gone = order.filter { it !in now }
        if (new.size == 1 && gone.isEmpty()) {
            order = order + new; moving = new[0]; inwards = true
            slide.snapTo(0f); slide.animateTo(1f, tween(330, easing = LinearOutSlowInEasing))
            launch { dip.snapTo(5f); dip.animateTo(0f, spring(.32f, 260f)) }
        } else if (gone.size == 1 && new.isEmpty()) {
            moving = gone[0]; inwards = false
            slide.snapTo(1f); slide.animateTo(0f, tween(260, easing = FastOutSlowInEasing)); order = order - gone.toSet()
            launch { dip.snapTo(-4f); dip.animateTo(0f, spring(.32f, 260f)) }
        } else if (new.isNotEmpty() || gone.isNotEmpty()) order = order.filter { it in now } + new
        moving = null
    }
    LaunchedEffect(away) {
        if (away) { shut.animateTo(1f, tween(700, 420, FastOutSlowInEasing)); road.snapTo(0f); road.animateTo(1f, tween(16_000, easing = LinearOutSlowInEasing)) }
        else { road.snapTo(0f); shut.animateTo(0f, tween(260)) }
    }
    val tints = move.things.associate { it.n to (roomTint(move, it.to)?.back ?: Color(0xFFF6F4EF)) }
    val l = look
    Canvas(modifier.clipToBounds()) { scene(400f, 214f) { van(l, order, tints, max(room, order.size), moving, slide.value, dip.value, shut.value, road.value * 5200f) } }
}

private fun DrawScope.van(l: Look, order: List<Int>, tints: Map<Int, Color>, room: Int, moving: Int?, slide: Float, dip: Float, shut: Float, road: Float) {
    val night = l.night
    val sky = if (night) listOf(Color(0xFF1B1D22), Color(0xFF2C2F37)) else listOf(Color(0xFFE4E7EA), Color(0xFFF7F8F9))
    drawRect(Brush.verticalGradient(sky, 0f, 180f), Offset(-40f, -400f), Size(480f, 600f))
    // Houses far off, going by when it drives.
    val far = if (night) Color(0xFF353943) else Color(0xFFD3D7DB)
    val near = if (night) Color(0xFF22252C) else Color(0xFFC3C8CD)
    for (i in 0..7) {
        val x = ((i * 92f - road * .16f) % 736f + 736f) % 736f - 120f; val h = 34f + (i * 29) % 34; val w = 58f + (i * 17) % 22
        box(x, 176f - h, w, h + 4, far); shape0(x - 5, 176f - h, w + 10, 17f, far); box(x + w * .2f, 184f - h, 8f, 9f, if (night) Color(0xFFFFE7A6) else sky[1]); box(x + w * .6f, 184f - h, 8f, 9f, if (night && i % 2 == 0) Color(0xFFFFE7A6) else sky[1])
    }
    for (i in 0..5) { val x = ((i * 150f - road * .42f) % 900f + 900f) % 900f - 160f; dot(x, 158f, 17f, near); dot(x + 13, 165f, 12f, near); dot(x - 13, 166f, 12f, near); box(x - 2, 164f, 4f, 16f, near) }
    box(-40f, 176f, 480f, 80f, if (night) Color(0xFF101114) else Color(0xFF3A3D42)); box(-40f, 176f, 480f, 4f, if (night) Color(0xFF3A3D44) else Color(0xFF8D9298))
    for (i in 0..7) { val x = ((i * 74f - road) % 592f + 592f) % 592f - 90f; box(x, 198f, 38f, 4.5f, Color(0xFFEDEEEF).copy(alpha = if (night) .5f else .9f), 1f) }

    oval(22f, 180f, 356f, 12f, Color.Black.copy(alpha = .35f))
    val bob = if (road > 0f) 1.1f * sin(road / 26f) else 0f
    val white = if (night) Color(0xFFD9DCE0) else Color.White
    val grey = if (night) Color(0xFF9FA4AB) else Color(0xFFD5D9DD)
    val dark = Color(0xFF17181B)
    translate(0f, dip * .55f + bob) {
        if (night) drawPath(pathOf("M376 144L520 110V220L376 156z"), Brush.horizontalGradient(listOf(Color(0xFFFFEFB8).copy(alpha = .55f), Color.Transparent), 376f, 470f))
        // The hold: floor, roof, and what is in it.
        box(24f, 30f, 256f, 126f, dark, 7f); box(30f, 38f, 244f, 108f, Color(0xFF2B2E33), 3f)
        drawRect(Brush.verticalGradient(listOf(Color.Black.copy(alpha = .45f), Color.Transparent), 38f, 74f), Offset(30f, 38f), Size(244f, 36f))
        var s = 52f
        while (s > 5f && floor(HOLD_W / s) * floor(HOLD_H / s) < room) s -= .5f
        val rows = floor(HOLD_H / s).toInt().coerceAtLeast(1)
        val card = l.card
        clipRect(if (moving != null) -60f else 30f, 0f, 274f, 160f) {
            order.forEachIndexed { i, n ->
                val x1 = 270f - (i / rows + 1) * s; val y1 = 145f - (i % rows + 1) * s
                val on = n == moving
                val x = if (on) -70f + (x1 + 70f) * slide else x1
                val y = if (on && slide < .75f) (145f - s) + (y1 - (145f - s)) * (slide / .75f).coerceIn(0f, 1f) else y1
                small(x, y, s, tints[n] ?: Color.White, card)
            }
        }
        box(24f, 30f, 256f, 9f, white, 4f); box(24f, 144f, 256f, 13f, white, 2f); box(24f, 152f, 256f, 5f, grey); box(24f, 30f, 7f, 126f, white, 2f); box(273f, 30f, 7f, 126f, white)
        // The side that shuts, with its folds.
        if (shut > 0f) {
            val w = 244f * shut
            box(30f, 38f, w, 107f, white)
            var x = 34f; while (x < 30f + w) { box(x, 38f, 3f, 107f, grey.copy(alpha = .45f)); x += 13f }
            if (shut > .85f) { val a = ((shut - .85f) / .15f); val c = dark.copy(alpha = a); shape("M112 92L152 62L192 92H183V124H121V92z", c); box(143f, 100f, 18f, 24f, white.copy(alpha = a)); box(168f, 68f, 8f, 14f, c) }
        }
        // The cab.
        shape("M280 157V66C280 58 285 54 292 54H326C336 54 341 58 346 67L360 97L374 104C379 107 381 111 381 117V150C381 154 379 157 375 157z", white)
        shape("M280 130H381V150C381 154 379 157 375 157H280z", grey)
        shape("M292 63H325C332 63 336 66 339 72L350 97H292z", if (night) Color(0xFF39424F) else Color(0xFF26303A)); shape("M300 63H314L302 97H292V73z", Color.White.copy(alpha = .16f))
        line("M288 104V150M288 104H352", 1.6f, dark.copy(alpha = .35f)); box(296f, 109f, 14f, 4f, dark, 2f); box(353f, 82f, 7f, 17f, dark, 3f)
        shape("M371 112C378 113 381 117 381 124H372C368 124 367 112 371 112z", Color(0xFFFFE9A8)); box(362f, 141f, 21f, 9f, dark, 3f); box(20f, 141f, 9f, 9f, Color(0xFFB9BDC2), 2f)
        box(196f, 157f, 74f, 8f, dark, 2f)
    }
    for (x in listOf(82f, 126f, 322f)) {
        dot(x, 166f + dip * .12f, 23.5f, dark); dot(x, 167f, 19.5f, Color(0xFF26282B)); dot(x, 167f, 10.5f, Color(0xFFC9CDD2)); dot(x, 167f, 4f, dark)
        rotate(road * 2.6f, Offset(x, 167f)) { for (a in 0..4) rotate(a * 72f, Offset(x, 167f)) { dot(x, 159.6f, 1.7f, dark) } }
    }
    if (shut < .05f) { drawPath(pathOf("M24 154L-40 180V186L24 160z"), Color(0xFF8D9298)); line("M20 158L-40 183", 1.4f, dark.copy(alpha = .5f)) }
}
private fun DrawScope.shape0(x: Float, y: Float, w: Float, h: Float, c: Color) = drawPath(androidx.compose.ui.graphics.Path().apply { moveTo(x, y); lineTo(x + w / 2, y - h); lineTo(x + w, y); close() }, c)

/** One small box of a stack, seen from the side. */
private fun DrawScope.small(x: Float, y: Float, s: Float, c: Color, card: Card) {
    val g = s * .035f
    box(x + g, y + g, s - 2 * g, s - 2 * g, card.face, s * .05f)
    box(x + g, y + g, s - 2 * g, s * .12f, card.lit, s * .05f); box(x + s * .84f, y + g, s * .125f, s - 2 * g, card.shade.copy(alpha = .7f), s * .04f)
    box(x + s * .24f, y + g, s * .52f, s - 2 * g, c); box(x + s * .24f, y + g, s * .52f, s * .12f, Color.White.copy(alpha = .28f)); box(x + s * .66f, y + g, s * .10f, s - 2 * g, Color.Black.copy(alpha = .10f))
}

// ---- the new home ------------------------------------------------------------------------------------------------

/** The new home from the street, a window for each room, lit in its colour. */
@Composable
fun HomeScene(move: Move, modifier: Modifier = Modifier) {
    val l = look
    val lamps = remember { Animatable(0f) }
    LaunchedEffect(Unit) { lamps.animateTo(1f, tween(1400, 150, LinearEasing)) }
    val lights = move.rooms.map { tintOf(it.color).back }
    Canvas(modifier.clipToBounds()) {
        scene(400f, 214f) {
            val night = l.night
            drawRect(Brush.verticalGradient(if (night) listOf(Color(0xFF14161B), Color(0xFF2B2F38)) else listOf(Color(0xFFDCE1E5), Color(0xFFF8F9FA)), 0f, 180f), Offset(-40f, -400f), Size(480f, 600f))
            val hill = if (night) Color(0xFF23262D) else Color(0xFFCBD0D4); oval(-80f, 146f, 260f, 90f, hill); oval(210f, 138f, 290f, 100f, hill)
            box(-40f, 184f, 480f, 60f, if (night) Color(0xFF101114) else Color(0xFF3A3D42)); box(-40f, 182f, 480f, 4f, if (night) Color(0xFF3A3D44) else Color(0xFF8D9298))
            val wall = if (night) Color(0xFFCDD0D5) else Color.White; val shade = if (night) Color(0xFF9FA4AB) else Color(0xFFDDE0E3); val dark = Color(0xFF17181B)
            box(268f, 30f, 22f, 50f, dark); shape("M52 84L200 12L348 84z", dark); box(72f, 82f, 256f, 102f, wall); box(280f, 82f, 48f, 102f, shade); drawRect(Brush.verticalGradient(listOf(Color.Black.copy(alpha = .22f), Color.Transparent), 82f, 96f), Offset(72f, 82f), Size(256f, 14f))
            dot(200f, 55f, 12f, wall); dot(200f, 55f, 9f, Color(0xFFFFE7A6))
            val spots = listOf(Offset(88f, 96f), Offset(134f, 96f), Offset(180f, 96f), Offset(226f, 96f), Offset(280f, 96f), Offset(88f, 140f), Offset(134f, 140f), Offset(236f, 140f), Offset(280f, 140f))
            spots.forEachIndexed { i, p ->
                val on = ((lamps.value * (spots.size + 2)) - i).coerceIn(0f, 1f)
                val c = lights.getOrNull(i % max(1, lights.size)) ?: Color(0xFFFFE7A6)
                box(p.x - 3, p.y - 3, 36f, 36f, dark, 2f); box(p.x, p.y, 30f, 30f, Color(0xFF3B4048).mix(c, on)); box(p.x, p.y, 30f, 12f, Color.White.copy(alpha = .22f * on)); box(p.x + 14, p.y, 2f, 30f, dark); box(p.x, p.y + 14, 30f, 2f, dark)
                if (on > 0f) drawCircle(Brush.radialGradient(listOf(c.copy(alpha = .30f * on), Color.Transparent), Offset(p.x + 15, p.y + 15), 38f), 38f, Offset(p.x + 15, p.y + 15))
            }
            box(180f, 134f, 42f, 50f, dark, 2f); box(184f, 138f, 34f, 46f, lights.firstOrNull() ?: Color(0xFFD43C23)); dot(212f, 162f, 2.6f, Color.White); box(174f, 182f, 54f, 5f, shade)
            for (x in listOf(50f, 350f)) { dot(x, 160f, 19f, dark); dot(x + 9, 170f, 14f, dark); dot(x - 9, 171f, 14f, dark) }
        }
    }
}

/** The roof over the rooms, for the house cut open. */
@Composable
fun Roof(modifier: Modifier = Modifier) {
    val c = wallColor; val lit = Color(0xFFFFE7A6)
    Canvas(modifier) {
        val w = size.width; val h = size.height
        box(w * .74f, h * .06f, w * .075f, h * .62f, c)
        drawPath(androidx.compose.ui.graphics.Path().apply { moveTo(0f, h); lineTo(w / 2, h * .04f); lineTo(w, h); close() }, c)
        val r = h * .15f; dot(w / 2, h * .60f, r, lit); box(w / 2 - r * .1f, h * .60f - r, r * .2f, r * 2, c); box(w / 2 - r, h * .60f - r * .1f, r * 2, r * .2f, c)
    }
}
val wallColor: Color @Composable get() = if (look.night) Color(0xFF43474E) else Color(0xFF1B1C1F)

// ---- the door ----------------------------------------------------------------------------------------------------

/** The room itself behind a number: a door swings open on its poster. */
@Composable
fun DoorScene(n: Int, name: String, tint: Tint) {
    val open = remember(n) { Animatable(0f) }
    val written = remember(n) { Animatable(0f) }
    LaunchedEffect(n) { launch { open.animateTo(1f, tween(520, 90, FastOutSlowInEasing)) }; written.animateTo(1f, tween(480, 260, LinearEasing)) }
    val s = remember(tint) { Shades(tint.back) }
    BoxWithConstraints(Modifier.fillMaxSize().background(tint.back)) {
        // The floor goes on under the bar with Undo; the number and the name stand in the middle of the wall above.
        val lift = 58f
        val wall = maxHeight - maxWidth * ((260f + lift) / 400f) - statusTop
        Canvas(Modifier.fillMaxSize()) { poster(name, tint.back, fitWidth = true, lift = lift) }
        Column(Modifier.padding(top = statusTop).fillMaxWidth().height(wall.coerceAtLeast(240.dp)), Arrangement.Center, Alignment.CenterHorizontally) {
            Canvas(Modifier.fillMaxWidth().height((wall * .56f).coerceIn(130.dp, 300.dp))) {
                val high = minOf(size.height, size.width * .78f / marksWidth(n, 1f))
                marks(n, Offset(size.width / 2, size.height / 2), high, tint.front, written.value)
            }
            Head(name, Modifier.padding(start = 20.dp, end = 20.dp, top = 22.dp), 64.dp.fixed, tint.front, 2, androidx.compose.ui.text.style.TextAlign.Center)
            Say("Tap for the next one", Modifier.padding(top = 12.dp).graphicsLayer { alpha = .82f }, tint.front, bold = true)
        }
        if (open.value < 1f) Canvas(Modifier.fillMaxSize().graphicsLayer {
            transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0f, .5f); rotationY = -96f * open.value; cameraDistance = 14f * density
        }) {
            val w = size.width; val h = size.height
            drawRect(s.deep); drawRect(Brush.horizontalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = .30f * open.value))))
            for ((t, b) in listOf(.07f to .40f, .46f to .92f)) for ((a, e) in listOf(.10f to .47f, .53f to .90f)) {
                drawRoundRect(s.ink.copy(alpha = .42f), Offset(w * a, h * t), Size(w * (e - a), h * (b - t)), CornerRadius(8f)); drawRoundRect(s.lit.copy(alpha = .30f), Offset(w * a, h * t), Size(w * (e - a), h * (b - t)), CornerRadius(8f), Stroke(3f))
            }
            drawCircle(s.glow, w * .035f, Offset(w * .93f, h * .435f)); drawCircle(Color.Black.copy(alpha = .2f), w * .035f, Offset(w * .932f, h * .438f), style = Stroke(3f))
        }
    }
}

/** Lets something as wide as the screen into a list that keeps [by] free at its sides. */
fun Modifier.bleed(by: Dp) = layout { m, c ->
    val x = by.roundToPx()
    val p = m.measure(c.copy(minWidth = c.maxWidth + 2 * x, maxWidth = c.maxWidth + 2 * x))
    layout(c.maxWidth, p.height) { p.place(-x, 0) }
}
