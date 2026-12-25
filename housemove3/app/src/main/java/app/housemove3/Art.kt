package app.housemove3

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.PathParser
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/* Everything the app draws: cardboard, marker pen, tape and paper. The light comes from the top left everywhere. */

// ---- a small pen -------------------------------------------------------------------------------------------------

private val paths = HashMap<String, Path>()
fun pathOf(d: String): Path = paths.getOrPut(d) { PathParser().parsePathString(d).toPath() }

fun DrawScope.box(x: Float, y: Float, w: Float, h: Float, c: Color, r: Float = 0f) =
    if (r == 0f) drawRect(c, Offset(x, y), Size(w, h)) else drawRoundRect(c, Offset(x, y), Size(w, h), CornerRadius(r))
fun DrawScope.dot(x: Float, y: Float, r: Float, c: Color) = drawCircle(c, r, Offset(x, y))
fun DrawScope.oval(x: Float, y: Float, w: Float, h: Float, c: Color) = drawOval(c, Offset(x, y), Size(w, h))
fun DrawScope.shape(d: String, c: Color) = drawPath(pathOf(d), c)
fun DrawScope.line(d: String, w: Float, c: Color) = drawPath(pathOf(d), c, style = Stroke(w, cap = StrokeCap.Round, join = StrokeJoin.Round))

/** Draws in a picture [w] by [h] that fills this space, keeping its shape: what does not fit is cut at the top or the sides. */
fun DrawScope.scene(w: Float, h: Float, fitWidth: Boolean = false, lift: Float = 0f, draw: DrawScope.() -> Unit) {
    val k = if (fitWidth) size.width / w else max(size.width / w, size.height / h)
    clipRect { withTransform({ translate((size.width - w * k) / 2, size.height - (h + lift) * k); scale(k, k, Offset.Zero) }) { draw() } }
}

fun Color.mix(other: Color, part: Float) = lerp(this, other, part)

// ---- cardboard ---------------------------------------------------------------------------------------------------

/** Cardboard by day, and by lamplight. */
class Card(night: Boolean) {
    private val k = if (night) .30f else 0f
    val face = Color(0xFFCE9C64).mix(Color(0xFF1A1009), k)
    val lit = Color(0xFFE2B781).mix(Color(0xFF1A1009), k)
    val shade = Color(0xFFB07F49).mix(Color(0xFF1A1009), k)
    val deep = Color(0xFF8B5F33).mix(Color(0xFF1A1009), k)
    val inside = Color(0xFF5E3F22).mix(Color(0xFF1A1009), k)
    val ink = Color(0xFF17130F)
    val print = Color(0xFF4A3118)
}

/** Fine ribs, as the paper lies over the waves inside the board. */
fun DrawScope.ribs(r: Rect, c: Color, step: Float) {
    var x = r.left + step / 2
    while (x < r.right) { drawLine(c, Offset(x, r.top), Offset(x, r.bottom), max(1f, step * .12f)); x += step }
}

private fun quad(a: Offset, b: Offset, c: Offset, d: Offset) = Path().apply { moveTo(a.x, a.y); lineTo(b.x, b.y); lineTo(c.x, c.y); lineTo(d.x, d.y); close() }

/**
 * A box seen from above: the four flaps round the opening [o], out to [all]. [fold] 0 is wide open, 1 is closed. Each flap
 * turns on its hinge, so on the way it stands up towards the eye and looks wider.
 */
fun DrawScope.flaps(all: Rect, o: Rect, c: Card, fold: Float, lines: Boolean = true) {
    val angle = fold.coerceIn(0f, 1f) * PI.toFloat()
    val out = cos(angle)
    val up = sin(angle)
    fun reach(open: Float, shut: Float) = if (out >= 0) out * open else out * shut
    val wide = up * min(o.width, o.height) * .09f
    val flare = (1 - fold).coerceIn(0f, 1f) * min(all.width, all.height) * .022f
    val turned = out < 0
    val dark = Color.Black.copy(alpha = up * .16f)
    fun flap(p: Path, tone: Color) { drawPath(p, tone); if (up > 0.02f) drawPath(p, dark) }
    // The two short sides go in first, the two long ones over them.
    val l = o.left - reach(o.left - all.left, o.width / 2.6f)
    val r = o.right + reach(all.right - o.right, o.width / 2.6f)
    flap(quad(Offset(o.left, o.top), Offset(l, o.top - wide - flare), Offset(l, o.bottom + wide + flare), Offset(o.left, o.bottom)), if (turned) c.shade else c.lit)
    flap(quad(Offset(o.right, o.top), Offset(r, o.top - wide - flare), Offset(r, o.bottom + wide + flare), Offset(o.right, o.bottom)), if (turned) c.shade else c.shade)
    val t = o.top - reach(o.top - all.top, o.height / 2)
    val b = o.bottom + reach(all.bottom - o.bottom, o.height / 2)
    flap(quad(Offset(o.left, o.top), Offset(o.left - wide - flare, t), Offset(o.right + wide + flare, t), Offset(o.right, o.top)), if (turned) c.face else c.lit.mix(c.face, .35f))
    flap(quad(Offset(o.left, o.bottom), Offset(o.left - wide - flare, b), Offset(o.right + wide + flare, b), Offset(o.right, o.bottom)), if (turned) c.lit.mix(c.face, .4f) else c.face)
    if (!lines) return
    val crease = max(1f, min(all.width, all.height) * .006f)
    if (fold < .98f) {
        drawLine(c.deep, Offset(o.left, o.top), Offset(o.right, o.top), crease); drawLine(c.deep, Offset(o.left, o.bottom), Offset(o.right, o.bottom), crease)
        drawLine(c.deep, Offset(o.left, o.top), Offset(o.left, o.bottom), crease); drawLine(c.deep, Offset(o.right, o.top), Offset(o.right, o.bottom), crease)
    } else drawLine(c.deep, Offset(o.left, o.center.y), Offset(o.right, o.center.y), crease * 1.6f)
}

/** The shade the walls of the box throw on what lies in it. */
fun DrawScope.depth(o: Rect) {
    val d = min(o.width, o.height) * .16f
    drawRect(Brush.verticalGradient(listOf(Color.Black.copy(alpha = .46f), Color.Transparent), o.top, o.top + d), o.topLeft, Size(o.width, d))
    drawRect(Brush.horizontalGradient(listOf(Color.Black.copy(alpha = .36f), Color.Transparent), o.left, o.left + d * .8f), o.topLeft, Size(d * .8f, o.height))
    drawRect(Brush.horizontalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = .14f)), o.right - d * .5f, o.right), Offset(o.right - d * .5f, o.top), Size(d * .5f, o.height))
}

/** A strip of tape: torn at both ends, with a little shine. [run] is how much of it is laid already. */
fun DrawScope.tape(r: Rect, c: Color, run: Float = 1f) {
    if (run <= 0f) return
    val right = r.left + r.width * run.coerceAtMost(1f)
    val teeth = (r.height / (5.5f * density)).toInt().coerceIn(4, 14)
    val step = r.height / teeth
    val bite = min(step * .62f, r.width * .05f)
    val p = Path().apply {
        moveTo(r.left + bite, r.top)
        lineTo(right - bite, r.top)
        for (i in 0 until teeth) { lineTo(right, r.top + step * (i + .5f)); lineTo(right - bite, r.top + step * (i + 1)) }
        lineTo(r.left + bite, r.bottom)
        for (i in teeth - 1 downTo 0) { lineTo(r.left, r.top + step * (i + .5f)); lineTo(r.left + bite, r.top + step * i) }
        close()
    }
    translate(0f, r.height * .035f) { drawPath(p, Color.Black.copy(alpha = .20f)) }
    drawPath(p, c)
    drawPath(p, Brush.verticalGradient(0f to Color.White.copy(alpha = .20f), .28f to Color.White.copy(alpha = .05f), .5f to Color.Transparent, 1f to Color.Black.copy(alpha = .10f), startY = r.top, endY = r.bottom))
    if (run < 1f) drawRoundRect(c.mix(Color.Black, .22f), Offset(right - r.height * .16f, r.top - r.height * .05f), Size(r.height * .2f, r.height * 1.1f), CornerRadius(r.height * .1f))
}

// ---- marker pen --------------------------------------------------------------------------------------------------

/** The ten figures as a hand writes them on a box, each in a space 60 wide and 100 high. */
private val FIGURES = listOf(
    listOf("M31 8C13 9 7 30 8 51C9 74 16 92 31 92C47 91 53 70 52 48C51 26 45 8 28 9"),
    listOf("M14 27C22 22 29 16 34 8C34 36 33 64 32 92"),
    listOf("M9 29C11 13 23 7 34 8C49 10 52 25 45 40C38 55 21 73 8 90C22 87 38 88 54 89"),
    listOf("M10 14C22 10 35 10 48 11C42 22 34 32 26 42C44 38 54 51 52 67C50 85 33 95 18 91C12 89 9 86 6 82"),
    listOf("M26 9C22 28 15 46 6 62C22 60 40 60 57 60", "M43 33C43 55 42 74 40 93"),
    listOf("M49 10C38 12 28 12 17 11C15 23 14 34 12 46C27 37 51 42 51 65C51 87 28 98 8 83"),
    listOf("M45 8C23 21 9 45 9 67C9 84 20 93 32 92C45 91 53 80 51 67C49 53 37 47 26 51C18 54 12 61 10 70"),
    listOf("M8 13C22 11 37 11 52 9C40 36 30 63 25 92"),
    listOf("M47 19C42 6 23 5 16 17C10 29 18 41 32 47C46 53 54 65 50 79C44 95 15 95 10 78C7 63 19 53 31 47C43 41 50 31 47 18"),
    listOf("M50 27C47 12 37 7 27 9C13 11 7 23 10 35C13 47 25 52 35 48C45 44 50 36 51 26C51 52 46 74 34 93"),
)
private val WIDTHS = floatArrayOf(60f, 46f, 62f, 60f, 62f, 60f, 60f, 58f, 60f, 60f)
private const val GAP = 9f

fun marksWidth(n: Int, high: Float): Float = "$n".let { s -> s.sumOf { WIDTHS[it - '0'].toDouble() }.toFloat() + GAP * (s.length - 1) } * high / 100f

/** Writes [n] with a broad marker, [high] tall, with its middle at [mid]. [done] of it is written so far. */
fun DrawScope.marks(n: Int, mid: Offset, high: Float, c: Color, done: Float = 1f) {
    if (done <= 0f) return
    val k = high / 100f
    val figures = "$n".map { it - '0' }
    val strokes = figures.sumOf { FIGURES[it].size }
    var at = 0
    withTransform({ translate(mid.x - marksWidth(n, high) / 2, mid.y - high / 2); scale(k, k, Offset.Zero) }) {
        var x = 0f
        for (f in figures) {
            for (d in FIGURES[f]) {
                val part = (done * strokes - at).coerceIn(0f, 1f); at++
                if (part <= 0f) continue
                val whole = pathOf(d)
                val p = if (part >= 1f) whole else Path().also { out -> PathMeasure().run { setPath(whole, false); getSegment(0f, length * part, out, true) } }
                // A chisel tip: the same line laid a few times along the slant of the pen.
                // More of them the larger it is, so that the edge stays smooth.
                val laid = (high / density / 9f).toInt().coerceIn(3, 26)
                for (i in 0..laid) { val s = (i.toFloat() / laid - .5f) * 3f; translate(x + s * 2.7f, -s * 1.7f) { drawPath(p, c, style = Stroke(11.5f, cap = StrokeCap.Round, join = StrokeJoin.Round)) } }
            }
            x += WIDTHS[f] + GAP
        }
    }
}

/** A ring drawn round something by hand, to say "this one". */
fun DrawScope.ring(c: Color, w: Float, done: Float = 1f) {
    val x = size.width; val y = size.height
    val p = Path().apply {
        moveTo(x * .12f, y * .16f)
        cubicTo(x * .42f, -y * .10f, x * .96f, -y * .02f, x * .99f, y * .46f)
        cubicTo(x * 1.01f, y * .98f, x * .62f, y * 1.06f, x * .34f, y * .99f)
        cubicTo(x * .02f, y * .93f, -x * .03f, y * .60f, x * .02f, y * .36f)
        cubicTo(x * .05f, y * .14f, x * .22f, y * .04f, x * .40f, y * .03f)
    }
    val q = if (done >= 1f) p else Path().also { out -> PathMeasure().run { setPath(p, false); getSegment(0f, length * done, out, true) } }
    drawPath(q, c, style = Stroke(w, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

/** A box that is closed: the lid, its seam, tape of its room's colour, and its number on the tape. */
fun DrawScope.shutBox(r: Rect, card: Card, n: Int?, tint: Tint?, tapeHigh: Float = .56f, figure: Float = .40f, lift: Boolean = true) {
    val s = min(r.width, r.height)
    val round = CornerRadius(s * .05f)
    if (lift) drawRoundRect(Color.Black.copy(alpha = .20f), Offset(r.left + s * .02f, r.top + s * .055f), r.size, round)
    drawRoundRect(Brush.linearGradient(listOf(card.lit, card.face, card.shade), r.topLeft, r.bottomRight), r.topLeft, r.size, round)
    val cy = r.center.y
    drawLine(card.deep, Offset(r.left, cy), Offset(r.right, cy), max(1f, s * .012f))
    val h = r.height * tapeHigh
    val band = Rect(r.left - s * .015f, cy - h / 2, r.right + s * .015f, cy + h / 2)
    tape(band, tint?.back ?: Color(0xFFF6F4EF))
    if (n != null) {
        val high = min(s * figure, (r.width * .84f) / marksWidth(n, 1f))
        marks(n, Offset(r.center.x, cy), high, tint?.front ?: card.ink)
    }
}

/** What printers put on cartons: this way up, fragile, keep dry. [x] is the left edge, [s] the height. */
fun DrawScope.cartonPrint(x: Float, y: Float, s: Float, c: Color) {
    val k = s / 40f
    withTransform({ translate(x, y); scale(k, k, Offset.Zero) }) {
        val w = 2.6f
        drawRoundRect(c, Offset(1.3f, 1.3f), Size(37.4f, 37.4f), CornerRadius(3f), Stroke(w))
        shape("M12 7L18.5 16H14.2V28H9.8V16H5.5z", c); shape("M28 7L34.5 16H30.2V28H25.8V16H21.5z", c); box(6f, 31f, 28f, 2.8f, c)
        translate(46f, 0f) {
            drawRoundRect(c, Offset(1.3f, 1.3f), Size(37.4f, 37.4f), CornerRadius(3f), Stroke(w))
            shape("M11 6H29C29 16 26 21 21.4 22.3V30H27V33H13V30H18.6V22.3C14 21 11 16 11 6z", c)
        }
        translate(92f, 0f) {
            drawRoundRect(c, Offset(1.3f, 1.3f), Size(37.4f, 37.4f), CornerRadius(3f), Stroke(w))
            shape("M20 13C27 13 32 17 33 23C31 21.5 28.7 21.5 26.6 23C24.7 21.5 22 21.5 20 23C18 21.5 15.3 21.5 13.4 23C11.3 21.5 9 21.5 7 23C8 17 13 13 20 13z", c)
            line("M20 22V30A3 3 0 0 0 26 30", 2.4f, c); line("M11 6V9M20 5V8M29 6V9", 2.4f, c)
        }
    }
}
