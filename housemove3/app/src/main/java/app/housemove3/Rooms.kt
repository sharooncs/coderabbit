package app.housemove3

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope

/* A poster for each kind of room, in shades of the room's own colour, so any colour makes a whole picture. Each is 400 by
   260 with the floor at 205; the wall goes on upwards for as long as the screen does. */

class Shades(base: Color) {
    val wall = base
    val lit = base.mix(Color.White, .20f)
    val pale = base.mix(Color.White, .62f)
    val dim = base.mix(Color(0xFF120A10), .17f)
    val deep = base.mix(Color(0xFF120A10), .38f)
    val ink = base.mix(Color(0xFF120A10), .76f)
    val glow = Color(0xFFFFF3CF).mix(base, .08f)
}

private fun DrawScope.ground(s: Shades) {
    box(-60f, -900f, 520f, 1106f, s.wall)
    box(-60f, 204f, 520f, 120f, s.dim); box(-60f, 198f, 520f, 7f, s.lit)
    box(-60f, 230f, 520f, 1.6f, s.deep); box(-60f, 249f, 520f, 1.6f, s.deep)
}
private fun DrawScope.cone(x: Float, y: Float, half: Float, to: Float, wide: Float, s: Shades) =
    drawPath(pathOf("M${x - half} ${y}L${x + half} ${y}L${x + wide} ${to}L${x - wide} ${to}z"), Brush.verticalGradient(listOf(s.glow.copy(alpha = .46f), s.glow.copy(alpha = 0f)), y, to))
private fun DrawScope.pendant(x: Float, y: Float, s: Shades, wide: Float = 24f, to: Float = 200f) {
    // The cord fades out above, so that it never runs through what is written there.
    drawRect(Brush.verticalGradient(listOf(s.ink.copy(alpha = 0f), s.ink), y - 78, y - 34), Offset(x - 1.3f, y - 78), androidx.compose.ui.geometry.Size(2.6f, 60f))
    cone(x, y, wide - 3, to, wide * 3.1f, s)
    shape("M${x - wide} ${y}C${x - wide} ${y - 20} ${x - 9} ${y - 24} ${x - 7} ${y - 30}H${x + 7}C${x + 9} ${y - 24} ${x + wide} ${y - 20} ${x + wide} ${y}z", s.ink)
    oval(x - wide * .62f, y - 3, wide * 1.24f, 7f, s.glow)
}
private fun DrawScope.window(x: Float, y: Float, w: Float, h: Float, s: Shades) {
    box(x - 5, y - 5, w + 10, h + 10, s.pale, 3f); box(x, y, w, h, s.glow)
    drawRect(Brush.linearGradient(listOf(s.lit.copy(alpha = .85f), s.glow.copy(alpha = .1f)), Offset(x, y + h), Offset(x + w, y)), Offset(x, y), androidx.compose.ui.geometry.Size(w, h))
    box(x + w / 2 - 2, y, 4f, h, s.pale); box(x, y + h / 2 - 2, w, 4f, s.pale); box(x - 10, y + h + 4, w + 20, 7f, s.pale, 2f)
}
private fun DrawScope.plant(x: Float, s: Shades, k: Float = 1f) {
    fun f(v: Float) = v * k
    shape("M$x ${176f}C${x - f(6f)} ${176 - f(40f)} ${x - f(34f)} ${176 - f(46f)} ${x - f(38f)} ${176 - f(66f)}C${x - f(14f)} ${176 - f(66f)} ${x - f(2f)} ${176 - f(40f)} $x 176z", s.ink)
    shape("M$x 176C${x + f(4f)} ${176 - f(44f)} ${x + f(32f)} ${176 - f(52f)} ${x + f(34f)} ${176 - f(76f)}C${x + f(10f)} ${176 - f(74f)} ${x - f(4f)} ${176 - f(40f)} $x 176z", s.deep)
    shape("M$x 176C${x - f(10f)} ${176 - f(50f)} ${x - f(8f)} ${176 - f(80f)} ${x + f(2f)} ${176 - f(96f)}C${x + f(14f)} ${176 - f(76f)} ${x + f(8f)} ${176 - f(42f)} $x 176z", s.ink)
    shape("M${x - f(19f)} 172H${x + f(19f)}L${x + f(14f)} 212H${x - f(14f)}z", s.pale); shape("M${x + f(4f)} 172H${x + f(19f)}L${x + f(14f)} 212H${x + f(6f)}z", s.lit)
}
private fun DrawScope.frame(x: Float, y: Float, w: Float, h: Float, s: Shades) {
    box(x + 3, y + 4, w, h, s.dim); box(x, y, w, h, s.ink); box(x + 5, y + 5, w - 10, h - 10, s.pale)
    shape("M${x + 5} ${y + h - 5}L${x + w * .4f} ${y + h * .45f}L${x + w * .62f} ${y + h * .7f}L${x + w * .76f} ${y + h * .56f}L${x + w - 5} ${y + h - 5}z", s.lit); dot(x + w * .72f, y + h * .32f, h * .09f, s.wall)
}
private fun DrawScope.shadow(x: Float, w: Float, s: Shades, y: Float = 214f) = oval(x, y - 7, w, 14f, s.deep.copy(alpha = .55f))

private val KINDS: List<Pair<Regex, DrawScope.(Shades) -> Unit>> = listOf(
    Regex("kitchen|pantry|cocina|cuisine|küche") to { s ->
        ground(s); window(196f, 42f, 74f, 62f, s); pendant(118f, 58f, s, 22f, 138f)
        box(24f, 92f, 78f, 5f, s.ink); box(32f, 74f, 12f, 18f, s.pale, 3f); box(48f, 70f, 10f, 22f, s.lit, 3f); box(64f, 76f, 14f, 16f, s.deep, 3f); box(82f, 72f, 10f, 20f, s.pale, 3f)
        shadow(296f, 92f, s); box(300f, 44f, 78f, 168f, s.pale, 9f); box(352f, 44f, 26f, 168f, s.lit, 9f); box(300f, 104f, 78f, 4f, s.dim); box(309f, 78f, 5f, 20f, s.ink, 2f); box(309f, 116f, 5f, 34f, s.ink, 2f)
        box(20f, 146f, 268f, 64f, s.lit); box(20f, 200f, 268f, 12f, s.ink); box(12f, 136f, 284f, 12f, s.ink, 3f)
        for (x in listOf(28f, 84f, 236f)) { box(x, 156f, 48f, 38f, s.wall, 3f); box(x + 18, 161f, 12f, 3f, s.ink, 1f) }
        box(144f, 152f, 84f, 48f, s.deep, 5f); box(152f, 166f, 68f, 26f, s.ink, 4f); box(156f, 170f, 60f, 18f, s.glow.copy(alpha = .85f), 3f); for (i in 0..3) dot(156f + i * 16, 159f, 2.4f, s.pale)
        box(160f, 112f, 44f, 25f, s.pale, 5f); box(154f, 118f, 56f, 5f, s.ink, 2f); box(163f, 107f, 38f, 6f, s.ink, 3f); line("M172 98C168 92 176 88 172 82M188 98C184 92 192 88 188 82", 3f, s.pale.copy(alpha = .8f))
        shape("M44 137L49 108H77L82 137z", s.ink); line("M50 108C52 92 74 92 76 108", 4.5f, s.ink); shape("M80 112L94 106V113L82 122z", s.ink); shape("M50 112H55L51 134H47z", s.deep)
        dot(256f, 128f, 8f, s.pale); dot(268f, 129f, 7f, s.deep); dot(262f, 121f, 7f, s.lit); shape("M244 126H282C280 137 246 137 244 126z", s.pale)
    },
    Regex("living|lounge|sitting|family|salon|majlis|tv") to { s ->
        ground(s); frame(120f, 34f, 76f, 54f, s); frame(208f, 48f, 44f, 40f, s)
        oval(36f, 214f, 330f, 34f, s.deep); oval(52f, 218f, 298f, 25f, s.lit)
        box(342f, 70f, 4f, 142f, s.ink); oval(324f, 206f, 40f, 9f, s.ink); cone(344f, 74f, 26f, 206f, 86f, s); shape("M318 76L328 36H360L370 76z", s.glow); shape("M348 36H360L370 76H354z", s.pale)
        shadow(62f, 246f, s); box(74f, 206f, 9f, 12f, s.ink); box(282f, 206f, 9f, 12f, s.ink)
        box(76f, 104f, 214f, 84f, s.deep, 20f); box(76f, 104f, 214f, 40f, s.deep.mix(s.wall, .25f), 20f)
        box(88f, 154f, 96f, 40f, s.pale, 9f); box(183f, 154f, 96f, 40f, s.pale, 9f); box(88f, 154f, 191f, 9f, Color.White.copy(alpha = .35f), 5f); box(182f, 158f, 3f, 34f, s.lit)
        box(56f, 134f, 38f, 74f, s.ink, 15f); box(272f, 134f, 38f, 74f, s.ink, 15f); box(80f, 188f, 206f, 18f, s.ink, 4f)
        drawPath(pathOf("M106 122L140 114L148 150L114 158z"), s.glow); drawPath(pathOf("M234 116L268 126L258 160L224 150z"), s.lit)
        plant(30f, s, .95f)
    },
    Regex("kid|child|nursery|baby|play|boy|girl") to { s ->
        ground(s)
        for (i in 0..8) { val x = 14f + i * 46; val y = 30f + 14 * kotlin.math.sin((i + .5) / 9 * Math.PI).toFloat(); shape("M${x - 15} ${y}H${x + 15}L$x ${y + 26}z", listOf(s.pale, s.ink, s.lit, s.deep)[i % 4]) }
        line("M-10 26C120 52 280 52 410 26", 2.4f, s.ink)
        shadow(28f, 176f, s); shape("M116 66L200 212H32z", s.pale); shape("M116 66L200 212H150z", s.lit); shape("M116 104L152 212H80z", s.ink); shape("M116 104L98 212H80z", s.deep); line("M108 52L122 74M124 52L110 74", 4f, s.ink)
        dot(116f, 192f, 13f, s.glow); cone(116f, 172f, 6f, 212f, 30f, s)
        shadow(224f, 70f, s); dot(244f, 148f, 9f, s.ink); dot(276f, 148f, 9f, s.ink); oval(236f, 176f, 48f, 40f, s.ink); dot(260f, 164f, 23f, s.ink); oval(248f, 164f, 24f, 18f, s.pale); dot(252f, 158f, 2.6f, s.pale); dot(268f, 158f, 2.6f, s.pale); dot(260f, 169f, 3f, s.ink); oval(250f, 188f, 20f, 20f, s.deep)
        shadow(304f, 88f, s); box(308f, 182f, 32f, 32f, s.pale, 3f); box(342f, 182f, 32f, 32f, s.deep, 3f); box(324f, 149f, 32f, 32f, s.ink, 3f); line("M324 198L317 206H331z", 3f, s.ink); dot(358f, 198f, 8f, s.pale); box(334f, 159f, 12f, 12f, s.glow, 1f)
        shape("M328 86l5.5 11.5 12.5 1.6-9.2 8.6 2.4 12.4-11.2-6.1-11.2 6.1 2.4-12.4-9.2-8.6 12.5-1.6z", s.glow); shape("M250 78l3.6 7.6 8.3 1-6.1 5.7 1.6 8.2-7.4-4-7.4 4 1.6-8.2-6.1-5.7 8.3-1z", s.pale)
    },
    Regex("bath|toilet|wc|shower|washroom") to { s ->
        box(-60f, -900f, 520f, 1106f, s.wall)
        for (y in 0..12) for (x in 0..10) box(-20f + x * 42 + (y % 2) * 21, 190f - y * 24, 40f, 22f, if ((x * 7 + y * 5) % 6 == 0) s.lit else s.wall.mix(s.lit, .35f), 2f)
        box(-60f, 204f, 520f, 120f, s.dim); for (x in 0..11) box(-50f + x * 44, 208f, 42f, 60f, if (x % 2 == 0) s.dim.mix(s.deep, .35f) else s.dim)
        oval(252f, 26f, 92f, 92f, s.ink); oval(258f, 32f, 80f, 80f, s.glow); shape("M270 92L322 44L330 56L284 104z", Color.White.copy(alpha = .55f))
        shadow(26f, 214f, s, 216f); line("M58 206C50 208 46 214 48 218M206 206C214 208 218 214 216 218", 8f, s.ink)
        shape("M26 134H240C240 184 222 208 194 208H72C44 208 26 184 26 134z", s.pale); shape("M150 134H240C240 184 222 208 194 208H140C158 190 158 160 150 134z", s.lit); box(18f, 126f, 230f, 13f, s.ink, 6.5f)
        for ((x, r) in listOf(56f to 14f, 78f to 18f, 102f to 13f, 124f to 17f, 146f to 12f, 38f to 10f)) dot(x, 124f - r * .3f, r, s.glow)
        dot(118f, 86f, 4f, s.glow); dot(134f, 74f, 6f, s.glow.copy(alpha = .8f)); dot(100f, 66f, 3.4f, s.glow.copy(alpha = .8f))
        line("M222 126V96C222 84 204 84 204 96V100", 7f, s.ink)
        oval(154f, 103f, 40f, 24f, s.ink); dot(185f, 97f, 12f, s.ink); shape("M195 96L206 99L195 103z", s.pale); dot(188f, 95f, 2f, s.pale)
        box(270f, 150f, 86f, 62f, s.deep, 4f); box(262f, 142f, 102f, 12f, s.ink, 4f); box(312f, 160f, 3f, 46f, s.ink); box(300f, 176f, 5f, 12f, s.pale, 2f); box(322f, 176f, 5f, 12f, s.pale, 2f); box(284f, 122f, 13f, 20f, s.pale, 3f); box(330f, 114f, 16f, 28f, s.lit, 4f); box(334f, 108f, 8f, 7f, s.ink, 2f)
        box(374f, 66f, 40f, 5f, s.ink); box(376f, 70f, 30f, 76f, s.pale, 3f); box(376f, 120f, 30f, 8f, s.ink)
    },
    Regex("hall|entr|corridor|lobby|porch|foyer") to { s ->
        ground(s); box(132f, 26f, 112f, 186f, s.pale, 3f); box(140f, 64f, 96f, 148f, s.ink); box(140f, 34f, 96f, 24f, s.glow); shape("M188 58L140 58L150 34H188zM188 58H236L226 34H188z", s.glow.mix(s.wall, .2f))
        box(150f, 74f, 34f, 52f, s.deep, 2f); box(192f, 74f, 34f, 52f, s.deep, 2f); box(150f, 138f, 34f, 64f, s.deep, 2f); box(192f, 138f, 34f, 64f, s.deep, 2f); dot(228f, 140f, 5f, s.glow)
        shape("M120 214H256L268 232H108z", s.deep); shape("M130 217H246L254 228H122z", s.lit)
        box(268f, 78f, 112f, 7f, s.ink, 3f); for (x in listOf(284f, 322f, 360f)) line("M$x 84V94A5 5 0 0 0 ${x + 9} 94", 4f, s.ink)
        shape("M276 98C286 90 300 90 310 98L318 178H266z", s.deep); shape("M293 94V178H266L276 98C282 94 288 93 293 94z", s.ink); line("M338 98C330 130 332 150 336 176M346 98C352 128 350 150 348 176", 8f, s.pale)
        box(262f, 190f, 120f, 9f, s.ink, 2f); box(268f, 198f, 7f, 16f, s.ink); box(368f, 198f, 7f, 16f, s.ink); shape("M286 214C286 206 298 208 304 204C308 210 318 208 320 214z", s.pale); shape("M326 214C326 206 338 208 344 204C348 210 358 208 360 214z", s.pale)
        shadow(26f, 58f, s); shape("M34 160H76L70 214H40z", s.pale); line("M48 162L38 96M58 162L62 88C62 78 74 78 74 88", 5f, s.ink); shape("M56 160L50 92L66 92z", s.deep); frame(24f, 40f, 58f, 44f, s)
    },
    Regex("study|office|library|work|desk") to { s ->
        ground(s); box(16f, 22f, 96f, 190f, s.ink, 3f)
        for (r in 0..3) { val y = 30f + r * 45; box(23f, y, 82f, 38f, s.deep); var x = 26f; var i = r * 3; while (x < 94) { val w = 7f + (i * 5) % 6; val h = 24f + (i * 7) % 12; box(x, y + 38 - h, w, h, listOf(s.pale, s.lit, s.wall, s.glow)[i % 4], 1f); x += w + 2; i++ } }
        window(290f, 32f, 78f, 70f, s)
        box(142f, 146f, 232f, 11f, s.ink, 3f); box(152f, 156f, 8f, 58f, s.ink); box(356f, 156f, 8f, 58f, s.ink); box(292f, 156f, 64f, 42f, s.deep, 2f); box(292f, 175f, 64f, 3f, s.ink); box(318f, 163f, 12f, 4f, s.pale, 2f); box(318f, 183f, 12f, 4f, s.pale, 2f)
        box(186f, 76f, 92f, 58f, s.ink, 5f); box(192f, 82f, 80f, 44f, s.pale, 2f); shape("M192 126L236 82H272V104L250 126z", s.lit); box(226f, 134f, 12f, 9f, s.ink); box(212f, 141f, 40f, 6f, s.ink, 3f)
        line("M316 146V130L300 108L326 94", 4f, s.ink); shape("M318 84L340 98L330 112L308 98z", s.ink); cone(322f, 104f, 9f, 146f, 32f, s)
        shadow(196f, 84f, s, 238f); box(208f, 132f, 60f, 56f, s.deep, 13f); box(214f, 138f, 48f, 44f, s.deep.mix(s.wall, .3f), 9f); box(202f, 188f, 72f, 13f, s.ink, 6f); box(235f, 200f, 6f, 22f, s.ink); line("M212 236L238 222L264 236M238 222V238", 6f, s.ink)
        box(160f, 134f, 15f, 13f, s.glow, 2f); line("M164 134L160 118M168 134V114M171 134L176 120", 2.6f, s.ink)
    },
    Regex("garage|workshop|tool|shed") to { s ->
        ground(s); box(14f, 30f, 150f, 88f, s.pale, 3f); for (y in 0..5) for (x in 0..10) dot(24f + x * 13, 40f + y * 14, 1.5f, s.lit)
        line("M36 48V92", 6f, s.ink); box(24f, 42f, 26f, 13f, s.ink, 3f); line("M72 46V72", 5f, s.deep); box(67f, 70f, 10f, 32f, s.ink, 4f); line("M100 100L118 54", 8f, s.ink); dot(120f, 50f, 9f, s.ink); dot(123f, 45f, 5f, s.pale); shape("M134 44H156L150 100H140z", s.deep); box(136f, 40f, 18f, 10f, s.ink, 3f)
        box(8f, 146f, 168f, 12f, s.ink, 2f); box(18f, 158f, 10f, 56f, s.ink); box(154f, 158f, 10f, 56f, s.ink); box(28f, 192f, 126f, 7f, s.deep); box(44f, 170f, 36f, 22f, s.pale, 2f); box(92f, 164f, 44f, 28f, s.lit, 2f); box(110f, 164f, 8f, 28f, s.deep)
        shape("M36 146L40 124H72L76 146z", s.deep); line("M46 124C46 114 66 114 66 124", 4f, s.deep); shape("M108 146V130H146V146z", s.pale); shape("M100 134H108V140H100z", s.ink)
        shadow(188f, 196f, s); drawCircle(s.ink, 40f, Offset(232f, 172f), style = androidx.compose.ui.graphics.drawscope.Stroke(8f)); drawCircle(s.ink, 40f, Offset(340f, 172f), style = androidx.compose.ui.graphics.drawscope.Stroke(8f))
        for (a in 0..5) { val t = a * Math.PI / 6; for (cx in listOf(232f, 340f)) { val dx = (38 * kotlin.math.cos(t)).toFloat(); val dy = (38 * kotlin.math.sin(t)).toFloat(); drawLine(s.lit, Offset(cx - dx, 172 - dy), Offset(cx + dx, 172 + dy), 1.4f) } }
        line("M232 172L262 122H318L340 172M262 122L284 172H232M284 172L318 122L312 102H334", 8f, s.pale); line("M248 114H276", 10f, s.ink); line("M262 122L258 112", 6f, s.ink); dot(284f, 172f, 9f, s.ink); line("M334 102C342 102 342 112 336 114", 6f, s.ink)
        box(196f, 24f, 178f, 6f, s.ink); box(206f, -10f, 40f, 34f, s.lit, 2f); box(252f, -4f, 52f, 28f, s.pale, 2f); box(310f, -14f, 44f, 38f, s.deep, 2f)
    },
    Regex("dining|breakfast") to { s ->
        ground(s); frame(24f, 38f, 74f, 58f, s); window(304f, 34f, 66f, 76f, s); pendant(200f, 62f, s, 42f, 146f)
        oval(50f, 214f, 300f, 34f, s.deep)
        for ((x, d) in listOf(70f to 1f, 330f to -1f)) {
            shadow(x - 28, 56f, s, 226f); line("M${x - 20 * d} 92L${x - 15 * d} 224M${x + 20 * d} 172V224", 7f, s.ink); box(minOf(x - 20 * d, x + 24 * d), 166f, 44f, 10f, s.ink, 4f)
            line("M${x - 20 * d} 94L${x - 17 * d} 142", 13f, s.ink); line("M${x - 19.4f * d} 104L${x - 17.6f * d} 132", 5f, s.deep)
        }
        box(96f, 146f, 208f, 12f, s.pale, 4f); box(96f, 154f, 208f, 7f, s.lit, 3f); shape("M190 160H210L216 214H184z", s.ink); oval(160f, 210f, 80f, 14f, s.ink); shape("M118 158H282L272 178H128z", s.lit)
        for (x in listOf(124f, 252f)) { oval(x, 139f, 36f, 9f, s.ink); oval(x + 6, 140.5f, 24f, 5f, s.deep) }
        for (x in listOf(170f, 236f)) { shape("M${x - 8} 112H${x + 8}C${x + 8} 124 ${x + 4} 128 ${x + 1.4f} 129V142H${x + 6}V145H${x - 6}V142H${x - 1.4f}V129C${x - 4} 128 ${x - 8} 124 ${x - 8} 112z", s.glow); shape("M${x - 7} 118H${x + 7}C${x + 6} 125 ${x - 6} 125 ${x - 7} 118z", s.deep) }
        shape("M194 146L190 120H214L210 146z", s.ink); line("M196 120C190 108 184 106 182 96M202 120V90M208 120C214 108 220 106 222 98", 3f, s.ink); dot(182f, 94f, 7f, s.pale); dot(202f, 86f, 8f, s.glow); dot(223f, 95f, 7f, s.pale)
    },
    Regex("laundry|utility|washing") to { s ->
        ground(s); line("M-20 44C120 66 280 66 420 44", 3f, s.ink)
        shape("M44 56L28 66L36 82L46 77V112H88V77L98 82L106 66L90 56C82 64 52 64 44 56z", s.pale); shape("M130 60H170V110H152V84H148V110H130z", s.deep); box(196f, 61f, 46f, 58f, s.glow, 2f); box(196f, 100f, 46f, 7f, s.lit); shape("M268 60H286V92C286 104 306 100 306 110C306 118 268 118 268 104z", s.ink); shape("M322 58H340V90C340 102 360 98 360 108C360 116 322 116 322 102z", s.ink)
        for (x in listOf(50f, 82f, 136f, 164f, 204f, 234f, 277f, 331f)) box(x - 2, 50f, 5f, 14f, s.ink, 2f)
        for (x in listOf(40f, 142f)) { shadow(x - 4, 102f, s); box(x, 126f, 94f, 88f, s.pale, 6f); box(x, 126f, 94f, 20f, s.lit, 6f); dot(x + 78, 136f, 5f, s.ink); box(x + 10, 132f, 26f, 8f, s.ink, 2f); dot(x + 47, 179f, 28f, s.deep); dot(x + 47, 179f, 21f, s.ink); drawArc(s.lit, 200f, 70f, false, Offset(x + 32, 164f), androidx.compose.ui.geometry.Size(30f, 30f), style = androidx.compose.ui.graphics.drawscope.Stroke(4f)) }
        shadow(258f, 112f, s); oval(270f, 146f, 48f, 34f, s.pale); oval(300f, 140f, 50f, 40f, s.glow); shape("M262 164H364L354 214H272z", s.ink); for (y in 0..2) for (x in 0..6) box(276f + x * 12, 174f + y * 12, 7f, 6f, s.deep, 1.5f)
    },
    Regex("balcon|garden|terrace|patio|yard|outdoor|roof") to { s ->
        box(-60f, -900f, 520f, 1200f, s.wall); dot(302f, 78f, 62f, s.lit); dot(302f, 78f, 44f, s.glow)
        shape("M-60 206V150C-20 128 20 134 60 146C100 120 150 126 190 148C240 126 300 124 340 146C380 130 420 136 460 150V206z", s.dim); box(-60f, 204f, 520f, 120f, s.pale); for (x in 0..12) box(-56f + x * 42, 204f, 2.4f, 80f, s.lit)
        box(-60f, 120f, 520f, 8f, s.ink); for (x in 0..21) box(-52f + x * 24, 126f, 4.4f, 80f, s.ink); box(-60f, 200f, 520f, 7f, s.ink)
        line("M-20 22C90 58 210 58 420 6", 2.4f, s.ink); for ((x, y) in listOf(24f to 38f, 82f to 47f, 142f to 49f, 204f to 45f, 266f to 35f, 330f to 24f)) { box(x - 2, y - 4, 4f, 7f, s.ink); dot(x, y + 7, 6.5f, s.glow) }
        plant(54f, s, 1.28f); plant(352f, s, 1.05f)
        shadow(134f, 158f, s, 236f); line("M160 236L236 150M150 158L276 236", 7f, s.ink); shape("M150 118C160 172 196 196 262 200L268 186C214 180 182 160 170 112z", s.glow); shape("M156 134L176 128L181 144L163 152zM176 168L192 154L206 166L194 182zM218 190L226 174L244 180L240 197z", s.deep)
    },
    Regex("loft|attic") to { s ->
        box(-60f, -900f, 520f, 1200f, s.deep); shape("M-60 206V170L200 -40L460 170V206z", s.wall); line("M-60 170L200 -40L460 170", 12f, s.ink); line("M40 92V206M360 92V206", 9f, s.deep); line("M84 56H316", 9f, s.deep)
        box(-60f, 204f, 520f, 120f, s.dim); for (y in listOf(218f, 236f, 254f)) box(-60f, y, 520f, 2.4f, s.deep)
        dot(200f, 46f, 31f, s.ink); dot(200f, 46f, 25f, s.glow); box(198f, 21f, 4f, 50f, s.ink); box(175f, 44f, 50f, 4f, s.ink)
        drawPath(pathOf("M178 60L222 60L312 230H112z"), Brush.verticalGradient(listOf(s.glow.copy(alpha = .5f), s.glow.copy(alpha = 0f)), 60f, 230f))
        shadow(84f, 124f, s, 216f); shape("M92 164C92 136 200 136 200 164z", s.ink); box(92f, 164f, 108f, 50f, s.pale, 3f); box(92f, 164f, 108f, 7f, s.ink); box(108f, 142f, 8f, 72f, s.deep); box(176f, 142f, 8f, 72f, s.deep); box(138f, 160f, 16f, 17f, s.glow, 2f); dot(146f, 169f, 2.6f, s.ink)
        shadow(226f, 100f, s, 216f); box(232f, 160f, 60f, 54f, s.lit, 2f); box(256f, 160f, 12f, 54f, s.pale); box(244f, 122f, 44f, 38f, s.pale, 2f); box(261f, 122f, 9f, 38f, s.deep); box(296f, 184f, 32f, 30f, s.deep, 2f); box(308f, 184f, 7f, 30f, s.pale)
        box(58f, 150f, 4f, 64f, s.ink); shape("M42 150L50 118H70L78 150z", s.pale); line("M320 206L346 116M338 206L364 116M326 188H343M331 170H348M336 152H353M341 134H358", 4.5f, s.ink)
    },
    Regex("stor|box|closet|wardrobe|dressing|basement|cellar") to { s ->
        ground(s); for (y in listOf(52f, 112f, 172f)) box(26f, y, 348f, 8f, s.ink); for (x in listOf(26f, 196f, 366f)) box(x, 14f, 8f, 200f, s.ink)
        fun carton(x: Float, y: Float, w: Float, h: Float, c: Color, t: Color) { box(x, y - h, w, h, c, 2f); box(x + w * .4f, y - h, w * .2f, h, t); box(x, y - h, w, 5f, Color.White.copy(alpha = .22f)) }
        carton(42f, 52f, 62f, 38f, s.pale, s.lit); carton(108f, 52f, 44f, 28f, s.deep, s.pale); carton(156f, 52f, 34f, 42f, s.lit, s.deep); carton(212f, 52f, 74f, 34f, s.lit, s.pale); carton(292f, 52f, 66f, 44f, s.pale, s.deep)
        carton(42f, 112f, 50f, 46f, s.deep, s.lit); carton(98f, 112f, 84f, 36f, s.pale, s.wall); carton(212f, 112f, 46f, 46f, s.pale, s.lit); dot(284f, 98f, 14f, s.ink); dot(284f, 98f, 6f, s.wall); carton(306f, 112f, 52f, 32f, s.lit, s.ink)
        carton(42f, 172f, 78f, 40f, s.lit, s.pale); shape("M130 172L136 142H176L182 172z", s.ink); line("M142 142C142 130 170 130 170 142", 4f, s.ink); carton(212f, 172f, 92f, 44f, s.deep, s.pale); carton(312f, 172f, 44f, 30f, s.pale, s.lit)
        carton(44f, 214f, 70f, 30f, s.pale, s.deep); carton(222f, 214f, 60f, 28f, s.lit, s.pale); carton(290f, 214f, 66f, 32f, s.pale, s.lit)
        line("M150 214L172 128M178 214L186 150", 4f, s.pale)
    },
    Regex("bed|guest|master|main") to { s ->
        ground(s); window(26f, 34f, 82f, 86f, s); shape("M12 22H46C48 60 40 100 22 132H12zM122 22H88C86 60 94 100 112 132H122z", s.pale); box(4f, 18f, 126f, 6f, s.ink, 3f)
        shadow(126f, 246f, s); box(136f, 200f, 9f, 16f, s.ink); box(352f, 200f, 9f, 16f, s.ink)
        shape("M132 172V96C132 78 146 70 164 70H332C350 70 364 78 364 96V172z", s.ink); shape("M146 172V100C146 90 154 84 164 84H332C342 84 350 90 350 100V172z", s.deep)
        box(152f, 122f, 90f, 40f, s.glow, 13f); box(254f, 122f, 90f, 40f, s.glow, 13f); box(156f, 150f, 82f, 10f, s.pale, 5f); box(258f, 150f, 82f, 10f, s.pale, 5f)
        box(132f, 156f, 232f, 50f, s.pale, 9f); box(132f, 168f, 232f, 38f, s.lit, 7f); box(132f, 156f, 232f, 14f, s.glow, 6f); shape("M132 178H364V188H132z", s.wall.mix(s.lit, .4f)); box(128f, 196f, 240f, 10f, s.ink, 3f)
        box(66f, 162f, 50f, 50f, s.deep, 3f); box(62f, 156f, 58f, 8f, s.ink, 2f); box(82f, 184f, 18f, 5f, s.pale, 2f); box(88f, 138f, 5f, 18f, s.ink); cone(90f, 136f, 18f, 206f, 58f, s); shape("M70 138L78 112H102L110 138z", s.glow); shape("M94 112H102L110 138H98z", s.pale)
        frame(216f, 20f, 66f, 40f, s)
    },
)

private val ANY: DrawScope.(Shades) -> Unit = { s ->
    ground(s); box(140f, 20f, 122f, 192f, s.pale, 3f); box(150f, 30f, 102f, 182f, s.glow)
    drawPath(pathOf("M150 212H252L330 262H90z"), Brush.verticalGradient(listOf(s.glow.copy(alpha = .75f), s.glow.copy(alpha = .1f)), 212f, 262f))
    shape("M150 30L212 48V232L150 212z", s.ink); shape("M160 48L202 59V116L160 110zM160 126L202 132V214L160 200z", s.deep); dot(204f, 134f, 5f, s.glow)
    plant(312f, s, 1.15f); frame(34f, 44f, 72f, 56f, s); shadow(36f, 74f, s); box(44f, 158f, 58f, 11f, s.ink, 4f); line("M50 168L46 212M96 168L100 212M50 158V112", 6f, s.ink); box(48f, 112f, 8f, 46f, s.ink, 4f); box(44f, 112f, 40f, 12f, s.ink, 5f)
}

/** The poster of the room called [name]. With [fitWidth] all of its width shows, and its floor reaches [lift] further down. */
fun DrawScope.poster(name: String, color: Color, fitWidth: Boolean = false, lift: Float = 0f) {
    val plain = plain(name)
    val draw = KINDS.firstOrNull { it.first.containsMatchIn(plain) }?.second ?: ANY
    val s = Shades(color)
    scene(400f, 260f, fitWidth, lift) { draw(s) }
}
