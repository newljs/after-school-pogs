package com.afterschoolpogs.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.afterschoolpogs.app.data.Tier

/** 与 res/values/colors.xml 同一套纸感配色。 */
object Paper {
    val base = Color(0xFFF6EFE0)
    val card = Color(0xFFFFFBF2)
    val sand = Color(0xFFE8DCC3)
    val ink = Color(0xFF1B2A1F)
    val inkSoft = Color(0xFF4A4A3F)
    val muted = Color(0xFF7A7566)
    val green = Color(0xFF4C7A3B)
    val gold = Color(0xFFE8A33D)
    val red = Color(0xFFB34A3A)
    val blue = Color(0xFF3E6B8C)
    val purple = Color(0xFF7A5B8C)
    val shade = Color(0xFF3A332A)
    val line = Color(0xFFD9CDB4)
}

data class TierStyle(
    val name: String,
    val ring: Color,
    val accent: Color,
    val soft: Color,
    val onAccent: Color
)

private val tiers = mapOf(
    Tier.CLASSIC to TierStyle(Tier.CLASSIC, Color(0xFFB7C795), Color(0xFF6E7F4B), Color(0xFFE7EBD8), Color(0xFF35401F)),
    Tier.RARE to TierStyle(Tier.RARE, Color(0xFF80CDFF), Color(0xFF2E7BA6), Color(0xFFDDEEF9), Color(0xFF0E3A50)),
    Tier.ULTIMATE to TierStyle(Tier.ULTIMATE, Color(0xFF6CF8D8), Color(0xFF1C8C77), Color(0xFFD8F5EE), Color(0xFF073B31)),
    Tier.BLACK_GOLD to TierStyle(Tier.BLACK_GOLD, Color(0xFFFFCC68), Color(0xFF8A5A0F), Color(0xFFF7E6C3), Color(0xFF3B2400)),
    Tier.CHAMPION to TierStyle(Tier.CHAMPION, Color(0xFFFFA7E6), Color(0xFF9B3B77), Color(0xFFF9DEEF), Color(0xFF4A0F35))
)

fun tierStyle(tier: String?): TierStyle = tiers[tier] ?: tiers.getValue(Tier.CLASSIC)

private val colors = lightColorScheme(
    primary = Paper.green,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDDE9CF),
    onPrimaryContainer = Color(0xFF23341A),
    secondary = Paper.gold,
    onSecondary = Color(0xFF3B2903),
    secondaryContainer = Color(0xFFF9E7C6),
    onSecondaryContainer = Color(0xFF4A3208),
    tertiary = Paper.blue,
    background = Paper.base,
    onBackground = Paper.ink,
    surface = Paper.card,
    onSurface = Paper.ink,
    surfaceVariant = Color(0xFFEFE6D3),
    onSurfaceVariant = Paper.inkSoft,
    outline = Paper.line,
    error = Paper.red
)

private val typography = Typography(
    headlineMedium = TextStyle(fontSize = 24.sp, lineHeight = 30.sp, fontWeight = FontWeight.Medium),
    titleLarge = TextStyle(fontSize = 19.sp, lineHeight = 26.sp, fontWeight = FontWeight.Medium),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.Medium),
    bodyLarge = TextStyle(fontSize = 15.sp, lineHeight = 23.sp),
    bodyMedium = TextStyle(fontSize = 13.5.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 17.sp),
    labelLarge = TextStyle(fontSize = 14.sp, fontWeight = FontWeight.Medium)
)

@Composable
fun PogsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = colors,
        typography = typography,
        content = content
    )
}
