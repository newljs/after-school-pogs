package com.afterschoolpogs.app.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.afterschoolpogs.app.data.Card
import com.afterschoolpogs.app.data.PendingPack
import com.afterschoolpogs.app.ui.GameViewModel
import com.afterschoolpogs.app.ui.Screen
import com.afterschoolpogs.app.ui.UiState
import com.afterschoolpogs.app.ui.components.ActionButton
import com.afterschoolpogs.app.ui.components.ALBUM_TABLE_PATH
import com.afterschoolpogs.app.ui.components.PACK_BAG_PATH
import com.afterschoolpogs.app.ui.components.PaperPanel
import com.afterschoolpogs.app.ui.components.Pog
import com.afterschoolpogs.app.ui.components.SectionHeading
import com.afterschoolpogs.app.ui.components.rememberAssetBitmap
import com.afterschoolpogs.app.ui.theme.Paper
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun OpenScreen(
    vm: GameViewModel,
    ui: UiState,
    expanded: Boolean,
    onNavigate: (Screen) -> Unit
) {
    val save = ui.save ?: return
    val pending = save.pending

    Box(Modifier.fillMaxSize()) {
        val table = rememberAssetBitmap(ALBUM_TABLE_PATH, 1400)
        if (table != null) {
            Image(table, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alpha = 0.35f)
        }
        if (pending == null) {
            EmptyOpen(onNavigate)
        } else {
            Column(
                Modifier
                    .fillMaxSize()
                    .padding(horizontal = if (expanded) 28.dp else 14.dp, vertical = 8.dp)
            ) {
                SectionHeading(
                    "拆卡包",
                    "第 ${(pending.slot + 1).toString().padStart(2, '0')} 包 · " +
                        if (pending.opened) "任选一张，看看背面透出的箔光。" else "按住袋口横向拖动，撕开封条。",
                    trailing = {
                        ActionButton("回到小卖部", { onNavigate(Screen.SHOP) }, secondary = true)
                    }
                )
                Spacer(Modifier.height(10.dp))
                if (!pending.opened) {
                    TearStage(pending, expanded, Modifier.weight(1f), onTear = vm::tear)
                } else {
                    RevealStage(vm, ui, pending, expanded, Modifier.weight(1f), onNavigate)
                }
            }
        }
    }
}

@Composable
private fun EmptyOpen(onNavigate: (Screen) -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        PaperPanel {
            Text("现在没有待拆的卡包", fontSize = 16.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.height(6.dp))
            Text("回小卖部挑一包，撕开封口就能翻卡。", fontSize = 13.sp, color = Paper.muted)
            Spacer(Modifier.height(12.dp))
            ActionButton("去小卖部", { onNavigate(Screen.SHOP) })
        }
    }
}

@Composable
private fun TearStage(
    pending: PendingPack,
    expanded: Boolean,
    modifier: Modifier,
    onTear: () -> Unit
) {
    val bag = rememberAssetBitmap(PACK_BAG_PATH, 900)
    val progress = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    var tearing by remember { mutableStateOf(false) }

    fun finish() {
        if (tearing) return
        tearing = true
        scope.launch {
            progress.animateTo(1f, tween(340, easing = FastOutSlowInEasing))
            onTear()
        }
    }

    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier
                    .width(if (expanded) 330.dp else 280.dp)
                    .height(if (expanded) 440.dp else 380.dp)
                    .pointerInput(Unit) {
                        detectHorizontalDragGestures(
                            onDragEnd = {
                                if (progress.value > 0.55f) {
                                    finish()
                                } else {
                                    scope.launch {
                                        progress.animateTo(0f, tween(180, easing = LinearEasing))
                                    }
                                }
                            },
                            onHorizontalDrag = { change, dragAmount ->
                                change.consume()
                                scope.launch {
                                    progress.snapTo(
                                        (progress.value + dragAmount / (size.width.coerceAtLeast(1) * 0.7f))
                                            .coerceIn(0f, 1f)
                                    )
                                }
                            }
                        )
                    }
                    .clickable { finish() },
                contentAlignment = Alignment.Center
            ) {
                if (bag != null) {
                    Image(bag, null, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                }
                // 撕口：随拖动变宽的一条暖光
                Box(
                    Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = if (expanded) 78.dp else 64.dp)
                        .fillMaxWidth(0.15f + 0.7f * progress.value)
                        .height(4.dp)
                        .clip(RoundedCornerShape(2.dp))
                        .background(Color(0xFFFFE7B0))
                )
                Box(
                    Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = if (expanded) 77.dp else 63.dp)
                        .fillMaxWidth()
                        .height(6.dp)
                        .background(Color(0x33FFFFFF))
                )
            }
            Spacer(Modifier.height(18.dp))
            Text(
                if (tearing) "撕开了" else "沿封口横向划开",
                fontSize = 13.sp,
                color = Paper.inkSoft
            )
            Spacer(Modifier.height(10.dp))
            ActionButton("帮我撕开", { finish() }, secondary = true)
        }
    }
}

@Composable
private fun RevealStage(
    vm: GameViewModel,
    ui: UiState,
    pending: PendingPack,
    expanded: Boolean,
    modifier: Modifier,
    onNavigate: (Screen) -> Unit
) {
    val byId = ui.cards.associateBy { it.id }
    val revealed = pending.revealed
    val all = revealed.size == pending.cards.size

    Column(modifier.fillMaxWidth()) {
        BoxWithConstraints(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
            val perRow = if (expanded) 5 else 3
            val spacing = if (expanded) 18.dp else 10.dp
            val maxDisc = if (expanded) 168.dp else 132.dp
            val discSize: Dp = minOf(maxDisc, (maxWidth - spacing * (perRow - 1) - 18.dp) / perRow)
            Column(
                verticalArrangement = Arrangement.spacedBy(if (expanded) 14.dp else 10.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                pending.cards.indices.chunked(perRow).forEach { rowSlots ->
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(spacing),
                        verticalAlignment = Alignment.Top
                    ) {
                        rowSlots.forEach { slot ->
                            val card = byId[pending.cards[slot]] ?: return@forEach
                            RevealCard(
                                card = card,
                                slot = slot,
                                revealed = revealed.contains(slot),
                                count = pending.receiptOf(slot),
                                size = discSize,
                                onClick = { vm.reveal(slot) }
                            )
                        }
                    }
                }
            }
        }

        PaperPanel(modifier = Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        "已翻开 ${revealed.size} / ${pending.cards.size} 张",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = Paper.ink
                    )
                    Text(
                        if (all) "都翻开了，可以放进卡册" else "点圆卡翻面，或一次全部翻开",
                        fontSize = 11.5.sp,
                        color = Paper.muted
                    )
                }
                ActionButton(
                    "全部翻开",
                    { vm.revealAll() },
                    enabled = !all,
                    secondary = true
                )
                Spacer(Modifier.width(8.dp))
                ActionButton(
                    "放进卡册",
                    { if (vm.collect()) onNavigate(Screen.ALBUM) },
                    enabled = all
                )
            }
        }
    }
}

@Composable
private fun RevealCard(
    card: Card,
    slot: Int,
    revealed: Boolean,
    count: Int,
    size: Dp,
    onClick: () -> Unit
) {
    val rotation = remember { Animatable(0f) }
    var appeared by remember { mutableStateOf(false) }
    LaunchedEffect(revealed) {
        if (revealed) rotation.animateTo(180f, tween(520, easing = FastOutSlowInEasing))
    }
    LaunchedEffect(Unit) {
        delay(slot * 60L)
        appeared = true
    }
    val scale by animateFloatAsState(if (appeared) 1f else 0.72f, tween(280), label = "deal-scale")
    val alphaValue by animateFloatAsState(if (appeared) 1f else 0f, tween(280), label = "deal-alpha")

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier.width(size + 12.dp)
    ) {
        Box(
            Modifier
                .graphicsLayer {
                    scaleX = scale
                    scaleY = scale
                    alpha = alphaValue
                }
                .clickable(enabled = !revealed, onClick = onClick)
        ) {
            Pog(card, size, rotation = rotation.value)
        }
        Spacer(Modifier.height(6.dp))
        Text(
            if (revealed) card.name else "点击翻开",
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
            color = if (revealed) Paper.ink else Paper.muted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
        Text(
            if (revealed) "${card.tier} · " + (if (count <= 1) "首次收集" else "第 $count 张") else "背面朝上",
            fontSize = 11.sp,
            color = Paper.muted,
            textAlign = TextAlign.Center,
            maxLines = 1,
            modifier = Modifier.fillMaxWidth()
        )
    }
}
