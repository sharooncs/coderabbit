package app.housemove3

import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import androidx.compose.ui.graphics.toArgb
import java.io.File
import java.text.DateFormat
import java.util.Date

/** The list on paper (A4): with photos and words for its owner, or numbers and rooms only for the movers. */
class Paper(private val store: Store, private val heavy: Typeface, private val body: Typeface) {
    private val w = 595
    private val h = 842
    private val edge = 34f

    fun write(move: Move, movers: Boolean, to: File, now: Date = Date()) {
        val doc = PdfDocument()
        try {
            val list = if (movers) move.moving() else move.things.sortedBy { it.n }
            val columns = if (movers) 2 else 1
            val rowH = if (movers) 40f else 82f
            val top = 92f
            val perColumn = ((h - top - 40f) / rowH).toInt()
            val pages = list.chunked(perColumn * columns).ifEmpty { listOf(emptyList()) }
            pages.forEachIndexed { p, on ->
                val page = doc.startPage(PdfDocument.PageInfo.Builder(w, h, p + 1).create())
                val c = page.canvas
                text(c, if (movers) "Which room?" else "Everything we are moving", edge, 58f, 30f, heavy)
                val when_ = DateFormat.getDateInstance(DateFormat.LONG).format(now)
                text(c, "${list.size} numbers, $when_" + if (pages.size > 1) ", page ${p + 1} of ${pages.size}" else "", edge, 76f, 11f, body, Color.DKGRAY)
                on.forEachIndexed { i, t ->
                    val x = edge + (i / perColumn) * ((w - 2 * edge + 16f) / columns)
                    row(c, move, t, x, top + (i % perColumn) * rowH, (w - 2 * edge - (columns - 1) * 16f) / columns, rowH - 6f, movers)
                }
                doc.finishPage(page)
            }
            to.parentFile?.mkdirs()
            to.outputStream().use { doc.writeTo(it) }
        } finally {
            doc.close()
        }
    }

    private fun row(c: Canvas, move: Move, t: Thing, x: Float, y: Float, width: Float, height: Float, movers: Boolean) {
        val tint = roomTint(move, t.to)
        val back = tint?.back?.toArgb() ?: Color.WHITE
        val fore = tint?.front?.toArgb() ?: Color.BLACK
        val block = RectF(x, y, x + if (movers) width else 92f, y + height)
        c.drawRoundRect(block, 7f, 7f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = back })
        if (tint == null) c.drawRoundRect(block, 7f, 7f, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1.2f })
        val name = move.name(t.to)
        if (movers) {
            text(c, "${t.n}", x + 10f, y + height - 8.5f, 27f, heavy, fore)
            text(c, ell(name, 19f, width - 74f), x + 62f, y + height - 10.5f, 19f, heavy, fore)
            return
        }
        val size = if (t.n > 999) 34f else 46f
        text(c, "${t.n}", block.centerX() - paint(size, heavy).measureText("${t.n}") / 2, y + height / 2 + size * .34f, size, heavy, fore)
        val pic = RectF(x + 100f, y, x + 100f + height * 1.25f, y + height)
        t.photos.firstOrNull()?.let { n ->
            BitmapFactory.decodeFile((store.small(n).takeIf { it.exists() } ?: store.photo(n)).path)?.let { b ->
                // Filled, not squashed: the middle of the picture in the frame's shape.
                val k = minOf(b.width / pic.width(), b.height / pic.height())
                val sw = pic.width() * k; val sh = pic.height() * k
                val src = Rect(((b.width - sw) / 2).toInt(), ((b.height - sh) / 2).toInt(), ((b.width + sw) / 2).toInt(), ((b.height + sh) / 2).toInt())
                c.drawBitmap(b, src, pic, Paint(Paint.FILTER_BITMAP_FLAG))
            }
        }
        val tx = pic.right + 12f
        val tw = (x + width - tx).toInt()
        text(c, ell(name, 19f, tw.toFloat()), tx, y + 18f, 19f, heavy)
        val l = StaticLayout.Builder.obtain(t.words, 0, t.words.length, TextPaint(paint(11.5f, body)), tw)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).setMaxLines(3).setEllipsize(TextUtils.TruncateAt.END).build()
        c.save(); c.translate(tx, y + 25f); l.draw(c); c.restore()
    }

    private fun paint(size: Float, face: Typeface, ink: Int = Color.BLACK) =
        Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = size; typeface = face; color = ink }

    private fun text(c: Canvas, s: String, x: Float, y: Float, size: Float, face: Typeface, ink: Int = Color.BLACK) =
        c.drawText(s, x, y, paint(size, face, ink))

    private fun ell(s: String, size: Float, width: Float) =
        TextUtils.ellipsize(s, TextPaint(paint(size, heavy)), width, TextUtils.TruncateAt.END).toString()
}
