package com.afterschoolpogs.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.afterschoolpogs.app.data.Tier
import com.afterschoolpogs.app.ui.theme.Paper
import com.afterschoolpogs.app.ui.theme.tierStyle

/** 金币：零花钱。 */
@Composable
fun CoinDisc(size: Dp, modifier: Modifier = Modifier) {
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2f
            drawCircle(color = Paper.gold, radius = r)
            drawCircle(
                color = Color(0xFFB97818),
                radius = r * 0.78f,
                style = androidx.compose.ui.graphics.drawscope.Stroke(width = r * 0.09f)
            )
        }
        Text(
            text = "币",
            color = Color(0xFF5B3A05),
            fontSize = (size.value * 0.46f).sp,
            fontWeight = FontWeight.Medium
        )
    }
}

@Composable
fun CoinChip(count: Int, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(50),
        color = Color(0xFFF9E7C6),
        border = BorderStroke(1.dp, Color(0xFFE3C48B)),
        modifier = modifier
    ) {
        Row(
            Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            CoinDisc(18.dp)
            Spacer(Modifier.width(6.dp))
            Text(
                text = "$count",
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium,
                color = Color(0xFF4A3208)
            )
            Spacer(Modifier.width(4.dp))
            Text("零花钱", fontSize = 11.sp, color = Paper.muted)
        }
    }
}

/** 稀有度小标签。 */
@Composable
fun TierTag(tier: String, modifier: Modifier = Modifier) {
    val style = tierStyle(tier)
    Surface(
        shape = RoundedCornerShape(50),
        color = style.soft,
        modifier = modifier
    ) {
        Text(
            text = tier,
            color = style.accent,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

/** 纸张面板，所有场景的容器。 */
@Composable
fun PaperPanel(
    modifier: Modifier = Modifier,
    padding: PaddingValues = PaddingValues(18.dp),
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = Paper.card,
        border = BorderStroke(1.dp, Paper.line),
        shadowElevation = 2.dp,
        modifier = modifier
    ) {
        Column(Modifier.padding(padding), content = content)
    }
}

@Composable
fun ActionButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    secondary: Boolean = false
) {
    if (secondary) {
        OutlinedButton(
            onClick = onClick,
            enabled = enabled,
            shape = RoundedCornerShape(50),
            border = BorderStroke(1.dp, if (enabled) Paper.green.copy(alpha = 0.55f) else Paper.line),
            colors = ButtonDefaults.outlinedButtonColors(
                contentColor = Paper.green,
                disabledContentColor = Paper.muted
            ),
            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 9.dp),
            modifier = modifier
        ) {
            Text(text, fontSize = 13.5.sp)
        }
    } else {
        Button(
            onClick = onClick,
            enabled = enabled,
            shape = RoundedCornerShape(50),
            colors = ButtonDefaults.buttonColors(
                containerColor = Paper.green,
                contentColor = Color.White,
                disabledContainerColor = Paper.sand,
                disabledContentColor = Paper.muted
            ),
            contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
            modifier = modifier
        ) {
            Text(text, fontSize = 14.sp, fontWeight = FontWeight.Medium)
        }
    }
}

/** 筛选/世界切换用的小圆角按钮。 */
@Composable
fun FilterPill(
    text: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(50),
        color = if (selected) Paper.green else Color.Transparent,
        border = BorderStroke(1.dp, if (selected) Paper.green else Paper.line),
        modifier = modifier
    ) {
        Text(
            text = text,
            color = if (selected) Color.White else Paper.inkSoft,
            fontSize = 12.5.sp,
            fontWeight = if (selected) FontWeight.Medium else FontWeight.Normal,
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(Color.Transparent)
                .padding(horizontal = 12.dp, vertical = 6.dp)
        )
    }
}

@Composable
fun SectionHeading(
    title: String,
    subtitle: String? = null,
    modifier: Modifier = Modifier,
    trailing: @Composable (() -> Unit)? = null
) {
    Row(
        modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 20.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            if (subtitle != null) {
                Text(
                    subtitle,
                    fontSize = 12.5.sp,
                    color = Paper.muted,
                    modifier = Modifier.padding(top = 3.dp)
                )
            }
        }
        trailing?.invoke()
    }
}

@Composable
fun Divider() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(Paper.line.copy(alpha = 0.7f))
    )
}

@Composable
fun StatBox(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Paper.base.copy(alpha = 0.7f))
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Text(label, fontSize = 11.sp, color = Paper.muted)
        Text(value, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
    }
}

/** 稀有度的竖排色条，用于卡片角标。 */
@Composable
fun TierStripe(tier: String, modifier: Modifier = Modifier) {
    val style = tierStyle(tier)
    Box(
        modifier
            .size(width = 4.dp, height = 18.dp)
            .clip(RoundedCornerShape(2.dp))
            .background(style.ring)
    )
}

@Composable
fun MiniDots(colors: List<Color>, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        colors.forEach { color ->
            Canvas(Modifier.size(6.dp)) {
                drawCircle(color = color)
            }
        }
    }
}
