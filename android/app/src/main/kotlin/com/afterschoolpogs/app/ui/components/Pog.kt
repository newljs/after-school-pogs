package com.afterschoolpogs.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.material3.Text
import com.afterschoolpogs.app.data.Card
import com.afterschoolpogs.app.data.Tier
import com.afterschoolpogs.app.ui.theme.Paper
import com.afterschoolpogs.app.ui.theme.tierStyle

/**
 * 一枚圆卡。正反面用 rotationY 翻转，箔光按稀有度叠加，
 * 未收集时只渲染剪影。
 */
@Composable
fun Pog(
    card: Card,
    size: Dp,
    modifier: Modifier = Modifier,
    back: Boolean = false,
    locked: Boolean = false,
    rotation: Float = 0f,
    elevation: Dp = 6.dp
) {
    val density = LocalDensity.current
    val px = with(density) { size.roundToPx() }
    val camera = with(density) { 14.dp.toPx() }
    val front = rememberAssetBitmap(card.assetPath, px)
    val backFace = rememberAssetBitmap(CARD_BACK_PATH, px)
    val style = tierStyle(card.tier)
    val face = if (rotation > 90f || back) backFace else front
    val foil = !back && !locked && rotation > 110f && Tier.rank(card.tier) >= 2

    Box(
        modifier = modifier
            .size(size)
            .shadow(elevation, CircleShape)
            .graphicsLayer {
                rotationY = rotation
                cameraDistance = camera
            },
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val radius = this.size.minDimension / 2f
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(style.ring.copy(alpha = 0.55f), Color.Transparent),
                    center = center,
                    radius = radius
                ),
                radius = radius
            )
            drawCircle(
                color = style.ring,
                radius = radius * 0.965f,
                style = Stroke(width = radius * 0.05f)
            )
            drawCircle(
                color = Paper.shade.copy(alpha = 0.16f),
                radius = radius * 0.935f,
                style = Stroke(width = radius * 0.012f)
            )
            if (card.isBig) {
                drawCircle(
                    color = style.ring.copy(alpha = 0.5f),
                    radius = radius * 0.80f,
                    style = Stroke(width = radius * 0.02f)
                )
            }
        }

        if (face != null) {
            Image(
                bitmap = face,
                contentDescription = if (locked) "未收集的圆卡" else card.name,
                modifier = Modifier
                    .size(size * 0.9f)
                    .clip(CircleShape),
                contentScale = ContentScale.Fit,
                colorFilter = if (locked) ColorFilter.tint(Paper.shade, BlendMode.SrcIn) else null,
                alpha = if (locked) 0.55f else 1f
            )
        } else {
            Box(
                Modifier
                    .size(size * 0.9f)
                    .clip(CircleShape)
                    .background(style.soft)
            )
        }

        if (foil) {
            Canvas(
                Modifier
                    .size(size * 0.9f)
                    .clip(CircleShape)
            ) {
                drawCircle(
                    brush = Brush.sweepGradient(
                        0f to Color.Transparent,
                        0.18f to Color.White.copy(alpha = 0.34f),
                        0.32f to Color.Transparent,
                        0.62f to Color.White.copy(alpha = 0.22f),
                        0.78f to Color.Transparent
                    ),
                    radius = this.size.minDimension / 2f
                )
            }
        }
    }
}

/** 空卡位：只留一圈纸色和等级字样。 */
@Composable
fun EmptySlot(tier: String, size: Dp, modifier: Modifier = Modifier) {
    val style = tierStyle(tier)
    Box(
        modifier = modifier.size(size),
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val radius = this.size.minDimension / 2f
            drawCircle(color = style.soft, radius = radius * 0.94f)
            drawCircle(
                color = style.ring.copy(alpha = 0.8f),
                radius = radius * 0.94f,
                style = Stroke(width = radius * 0.04f)
            )
        }
        Text(
            text = "待\n选",
            color = Paper.muted,
            fontSize = (size.value * 0.13f).sp,
            fontWeight = FontWeight.Normal,
            lineHeight = (size.value * 0.17f).sp
        )
    }
}

/** 圆卡上的瞄准落点标记。 */
@Composable
fun AimMark(offset: Offset, radiusPx: Float, modifier: Modifier = Modifier) {
    Canvas(modifier = modifier.fillMaxSize()) {
        drawCircle(
            color = Color(0xE6FFFFFF),
            radius = radiusPx,
            center = offset,
            style = Stroke(width = 3f)
        )
        drawCircle(
            color = Color(0x99000000),
            radius = radiusPx * 0.35f,
            center = offset,
            style = Stroke(width = 2f)
        )
    }
}
