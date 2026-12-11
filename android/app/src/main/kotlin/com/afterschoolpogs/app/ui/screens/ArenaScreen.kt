package com.afterschoolpogs.app.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.afterschoolpogs.app.data.Card
import com.afterschoolpogs.app.data.GameEngine
import com.afterschoolpogs.app.data.MatchState
import com.afterschoolpogs.app.ui.GameViewModel
import com.afterschoolpogs.app.ui.Screen
import com.afterschoolpogs.app.ui.UiState
import com.afterschoolpogs.app.ui.components.ActionButton
import com.afterschoolpogs.app.ui.components.AimMark
import com.afterschoolpogs.app.ui.components.ARENA_TABLE_PATH
import com.afterschoolpogs.app.ui.components.EmptySlot
import com.afterschoolpogs.app.ui.components.PaperPanel
import com.afterschoolpogs.app.ui.components.Pog
import com.afterschoolpogs.app.ui.components.SectionHeading
import com.afterschoolpogs.app.ui.components.rememberAssetBitmap
import com.afterschoolpogs.app.ui.theme.Paper
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private enum class ArenaStage { MENU, PRACTICE, CHOOSE, MATCH }

@Composable
fun ArenaScreen(
    vm: GameViewModel,
    ui: UiState,
    expanded: Boolean,
    onNavigate: (Screen) -> Unit
) {
    val save = ui.save ?: return
    var stageName by rememberSaveable { mutableStateOf(ArenaStage.MENU.name) }
    var practiceTargetId by rememberSaveable { mutableStateOf<String?>(null) }
    val wager = remember { mutableStateListOf<String>() }
    val stage = ArenaStage.valueOf(stageName)

    LaunchedEffect(stage, save.match) {
        if (stage == ArenaStage.MATCH && save.match == null) {
            stageName = ArenaStage.MENU.name
        }
    }

    Box(Modifier.fillMaxSize()) {
        val concrete = rememberAssetBitmap(ARENA_TABLE_PATH, 1400)
        if (concrete != null) {
            Image(concrete, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alpha = 0.3f)
        }
        Column(
            Modifier
                .fillMaxSize()
                .padding(horizontal = if (expanded) 26.dp else 14.dp, vertical = 8.dp)
        ) {
            SectionHeading(
                if (stage == ArenaStage.PRACTICE) "练习场" else "拍卡场",
                "把对手的卡拍到背面朝上，就能赢下那张卡。",
                trailing = {
                    if (stage != ArenaStage.MENU) {
                        ActionButton("场地选择", { stageName = ArenaStage.MENU.name }, secondary = true)
                    }
                }
            )
            Spacer(Modifier.height(10.dp))
            when (stage) {
                ArenaStage.MENU -> ArenaMenu(
                    ui = ui,
                    expanded = expanded,
                    onPractice = {
                        practiceTargetId = vm.practiceTarget()?.id
                        stageName = ArenaStage.PRACTICE.name
                    },
                    onChoose = {
                        wager.clear()
                        stageName = ArenaStage.CHOOSE.name
                    },
                    onResume = { stageName = ArenaStage.MATCH.name },
                    onNavigate = onNavigate
                )

                ArenaStage.PRACTICE -> PracticeArena(
                    vm = vm,
                    expanded = expanded,
                    targetId = practiceTargetId,
                    onTarget = { practiceTargetId = it },
                    modifier = Modifier.weight(1f)
                )

                ArenaStage.CHOOSE -> ChooseArena(
                    vm = vm,
                    ui = ui,
                    wager = wager,
                    modifier = Modifier.weight(1f),
                    onStart = {
                        if (vm.startMatch(wager.toList())) {
                            stageName = ArenaStage.MATCH.name
                        }
                    },
                    onNavigate = onNavigate
                )

                ArenaStage.MATCH -> {
                    val match = save.match
                    if (match != null && match.isFinished) {
                        MatchResult(
                            vm = vm,
                            match = match,
                            expanded = expanded,
                            modifier = Modifier.weight(1f),
                            onAgain = {
                                vm.finishMatch()
                                wager.clear()
                                stageName = ArenaStage.CHOOSE.name
                            },
                            onNavigate = onNavigate
                        )
                    } else if (match != null) {
                        MatchArena(
                            vm = vm,
                            match = match,
                            expanded = expanded,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ArenaMenu(
    ui: UiState,
    expanded: Boolean,
    onPractice: () -> Unit,
    onChoose: () -> Unit,
    onResume: () -> Unit,
    onNavigate: (Screen) -> Unit
) {
    val match = ui.save?.match
    val inProgress = match != null && !match.isFinished
    val finished = match != null && match.isFinished
    val save = ui.save

    val practice: @Composable (Modifier) -> Unit = { modifier ->
        PaperPanel(modifier) {
            Text("练习场", fontSize = 18.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.height(6.dp))
            Text(
                "用借来的卡练手。瞄准边缘，在金色区锁定力度。首次拍翻奖励 1 枚零花钱。",
                fontSize = 12.5.sp,
                lineHeight = 19.sp,
                color = Paper.inkSoft
            )
            Spacer(Modifier.height(12.dp))
            ActionButton(
                if (save?.practiceReward == true) "再练几拍" else "借卡练习",
                onPractice
            )
        }
    }
    val wagerPanel: @Composable (Modifier) -> Unit = { modifier ->
        PaperPanel(modifier) {
            Text("赢卡场", fontSize = 18.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.height(6.dp))
            Text(
                "带 3 张已收集的圆卡与电脑轮流拍。被对手拍翻的卡会输给对手，每局结束奖励 1 枚零花钱。",
                fontSize = 12.5.sp,
                lineHeight = 19.sp,
                color = Paper.inkSoft
            )
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (inProgress) {
                    ActionButton("继续本局", onResume)
                } else {
                    ActionButton("挑卡开局", onChoose)
                }
                if (finished) {
                    ActionButton("上局结果", onResume, secondary = true)
                }
            }
        }
    }

    if (expanded) {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth()) {
            practice(Modifier.weight(1f))
            wagerPanel(Modifier.weight(1f))
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            practice(Modifier.fillMaxWidth())
            wagerPanel(Modifier.fillMaxWidth())
        }
    }

    Spacer(Modifier.height(14.dp))
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            "战绩：赢 ${save?.won ?: 0} 张 · 输 ${save?.lost ?: 0} 张",
            fontSize = 12.sp,
            color = Paper.muted
        )
        Spacer(Modifier.weight(1f))
        if (ui.cards.count { (save?.cardsOf(it.id) ?: 0) > 0 } < 3) {
            Text("持有 3 张圆卡就能开局，可以先借卡练手。", fontSize = 12.sp, color = Paper.muted)
        }
    }
}

@Composable
private fun PracticeArena(
    vm: GameViewModel,
    expanded: Boolean,
    targetId: String?,
    onTarget: (String) -> Unit,
    modifier: Modifier
) {
    val target = vm.card(targetId) ?: vm.practiceTarget()
    if (target == null) {
        Box(modifier, contentAlignment = Alignment.Center) {
            Text("卡池是空的", fontSize = 13.sp, color = Paper.muted)
        }
        return
    }
    val attacker = vm.card(GameEngine.STARTER_CARDS[0])
    var message by remember { mutableStateOf<String?>(null) }
    val rotation = remember(target.id) { Animatable(0f) }
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(target.id) { message = null }

    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            StrikeFieldCard(
                target = target,
                targetRotation = rotation.value,
                attacker = attacker,
                enabled = !busy,
                message = message,
                defaultHint = "目标卡 · ${target.name}",
                resetKey = target.id,
                modifier = Modifier.fillMaxWidth(),
                onStrike = { x, y, timing ->
                    if (busy) return@StrikeFieldCard
                    val result = vm.evaluatePractice(target.id, x, y, timing)
                        ?: return@StrikeFieldCard
                    message = result.label
                    if (result.flip) {
                        busy = true
                        scope.launch {
                            vm.awardPractice()
                            rotation.animateTo(180f, tween(430))
                            delay(650)
                            vm.practiceTarget()?.let { onTarget(it.id) }
                            busy = false
                        }
                    }
                }
            )
            Text(
                "用手里圆卡的前沿瞄准，点场地开始蓄力，再点一次出手。练习用卡会自动摆回。",
                fontSize = 11.5.sp,
                color = Paper.muted
            )
        }
        if (expanded) {
            Column(
                Modifier.width(300.dp).fillMaxHeight(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                PaperPanel {
                    Text("怎么拍", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "1. 点目标卡的边缘，决定落点和来向。\n2. 指针开始往返。\n3. 进入金色区再点一次锁定力度。",
                        fontSize = 12.5.sp,
                        lineHeight = 20.sp,
                        color = Paper.inkSoft
                    )
                }
                PaperPanel {
                    Text("练习提示", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "砸正中间只会把卡片震动，擦边太轻或过猛也翻不过来。落点越接近目标半径的 0.86 倍、" +
                            "出手方向越朝向卡心，评分越高。",
                        fontSize = 12.5.sp,
                        lineHeight = 20.sp,
                        color = Paper.inkSoft
                    )
                }
            }
        }
    }
}

@Composable
private fun MatchArena(
    vm: GameViewModel,
    match: MatchState,
    expanded: Boolean,
    modifier: Modifier
) {
    val round = match.round
    val isPlayer = match.isPlayerTurn
    val targetId = (if (isPlayer) match.enemy else match.player).getOrNull(round)
    val attackerId = (if (isPlayer) match.player else match.enemy).getOrNull(round)
    val liveTarget = vm.card(targetId)
    val attacker = vm.card(attackerId)
    if (liveTarget == null) {
        Box(modifier, contentAlignment = Alignment.Center) {
            Text("本局数据不完整，回场地选择重新开局。", fontSize = 13.sp, color = Paper.muted)
        }
        return
    }

    var message by remember { mutableStateOf<String?>(null) }
    // 结算动画期间留住刚被拍的那张，动画结束再换成下一轮目标
    var frozen by remember { mutableStateOf<Card?>(null) }
    val target = frozen ?: liveTarget
    val rotation = remember(target.id) { Animatable(0f) }
    val scope = rememberCoroutineScope()
    val busy = frozen != null

    LaunchedEffect(match.turn) {
        if (isPlayer || match.isFinished) return@LaunchedEffect
        while (frozen != null) delay(50)
        delay(420)
        if (!isPlayer || match.isFinished) return@LaunchedEffect
        val oldTarget = target
        frozen = oldTarget
        val result = vm.cpuStrike()
        if (result == null) {
            frozen = null
            return@LaunchedEffect
        }
        message = if (result.flip) {
            "电脑拍翻了你的「${oldTarget.name}」"
        } else {
            "电脑没拍翻：${result.label}"
        }
        scope.launch {
            if (result.flip) {
                rotation.animateTo(180f, tween(430))
                delay(620)
            } else {
                delay(320)
            }
            frozen = null
        }
    }

    val wins = match.records.count { it.isPlayer && it.flipped }
    val losses = match.records.count { !it.isPlayer && it.flipped }

    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            PaperPanel(Modifier.fillMaxWidth(), padding = PaddingValues(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "第 ${round + 1} / 3 轮 · ${if (isPlayer) "轮到你拍" else "轮到电脑拍"}",
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.Medium,
                        color = Paper.ink
                    )
                    Spacer(Modifier.weight(1f))
                    Text("你赢 $wins 张 · 对手赢 $losses 张", fontSize = 12.sp, color = Paper.muted)
                }
            }
            StrikeFieldCard(
                target = target,
                targetRotation = rotation.value,
                attacker = attacker,
                enabled = isPlayer && !busy,
                message = message,
                defaultHint = if (isPlayer) "目标卡 · ${target.name}" else "电脑正瞄准你的 ${target.name}",
                resetKey = match.turn,
                modifier = Modifier.fillMaxWidth(),
                onStrike = { x, y, timing ->
                    if (!isPlayer || busy) return@StrikeFieldCard
                    val oldTarget = target
                    val result = vm.strike(x, y, timing) ?: return@StrikeFieldCard
                    message = result.label
                    frozen = oldTarget
                    scope.launch {
                        if (result.flip) {
                            rotation.animateTo(180f, tween(430))
                            delay(620)
                        } else {
                            delay(320)
                        }
                        frozen = null
                    }
                }
            )
            if (!expanded) {
                MatchLineup(match, { vm.card(it) })
            }
        }
        if (expanded) {
            Column(
                Modifier.width(300.dp).fillMaxHeight().verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                MatchLineup(match, { vm.card(it) })
                MatchRecords(match, { vm.card(it) })
            }
        }
    }
}

@Composable
private fun StrikeFieldCard(
    target: Card,
    targetRotation: Float,
    attacker: Card?,
    enabled: Boolean,
    message: String?,
    defaultHint: String,
    resetKey: Any,
    modifier: Modifier,
    onStrike: (Float, Float, Float) -> Unit
) {
    var charging by remember { mutableStateOf(false) }
    var aim by remember { mutableStateOf<Offset?>(null) }
    var aimNorm by remember { mutableStateOf<Offset?>(null) }
    var fieldWidth by remember { mutableFloatStateOf(0f) }
    var fieldHeight by remember { mutableFloatStateOf(0f) }
    val charge = remember { Animatable(0f) }
    val density = LocalDensity.current

    LaunchedEffect(resetKey) {
        charging = false
        aim = null
        aimNorm = null
        charge.snapTo(0f)
    }
    LaunchedEffect(charging) {
        if (charging) {
            while (true) {
                charge.animateTo(1f, tween(1500, easing = LinearEasing))
                charge.animateTo(0f, tween(1500, easing = LinearEasing))
            }
        }
    }

    val targetSize = if (fieldHeight <= 0f) 160.dp else with(density) { (fieldHeight * 0.52f).toDp() }

    PaperPanel(modifier = modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("蓄力时机", fontSize = 13.5.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.width(8.dp))
            Text(
                when {
                    !enabled -> "轮到电脑"
                    charging -> "指针进金区就锁定"
                    else -> "先点目标卡边缘"
                },
                fontSize = 11.5.sp,
                color = Paper.muted
            )
            Spacer(Modifier.weight(1f))
            ActionButton(
                "锁定力度",
                {
                    val norm = aimNorm
                    if (norm != null) {
                        charging = false
                        onStrike(norm.x, norm.y, charge.value)
                    }
                },
                enabled = enabled && charging && aimNorm != null,
                secondary = true
            )
        }
        Spacer(Modifier.height(8.dp))
        Canvas(
            Modifier
                .fillMaxWidth()
                .height(44.dp)
        ) {
            val trackHeight = this.size.height * 0.30f
            val top = this.size.height * 0.26f
            val w = this.size.width
            drawRoundRect(
                color = Paper.sand,
                topLeft = Offset(0f, top),
                size = Size(w, trackHeight),
                cornerRadius = CornerRadius(trackHeight / 2f)
            )
            drawRect(
                color = Color(0x4D4C7A3B),
                topLeft = Offset(w * GameEngine.GOOD_START, top),
                size = Size(w * (GameEngine.GOOD_END - GameEngine.GOOD_START), trackHeight)
            )
            drawRect(
                color = Paper.gold,
                topLeft = Offset(w * GameEngine.PERFECT_START, top),
                size = Size(w * (GameEngine.PERFECT_END - GameEngine.PERFECT_START), trackHeight)
            )
            val x = w * charge.value
            drawLine(
                color = Paper.ink,
                start = Offset(x, top - trackHeight * 0.55f),
                end = Offset(x, top + trackHeight * 1.55f),
                strokeWidth = 3f
            )
        }
        Row(Modifier.fillMaxWidth()) {
            Text("偏轻", fontSize = 10.5.sp, color = Paper.muted)
            Spacer(Modifier.weight(1f))
            Text("最佳区", fontSize = 10.5.sp, color = Color(0xFF8A5A0F))
            Spacer(Modifier.weight(1f))
            Text("过猛", fontSize = 10.5.sp, color = Paper.muted)
        }
        Spacer(Modifier.height(10.dp))

        Box(
            Modifier
                .fillMaxWidth()
                .aspectRatio(1.45f)
                .clip(RoundedCornerShape(16.dp))
                .background(Paper.sand)
                .onSizeChanged {
                    fieldWidth = it.width.toFloat()
                    fieldHeight = it.height.toFloat()
                }
                .pointerInput(enabled, charging, resetKey) {
                    detectTapGestures { offset ->
                        if (!enabled) return@detectTapGestures
                        if (!charging) {
                            val r = minOf(size.width, size.height) * 0.26f
                            val cx = size.width / 2f
                            val cy = size.height / 2f
                            aim = offset
                            aimNorm = Offset((offset.x - cx) / r, (offset.y - cy) / r)
                            charging = true
                        } else {
                            charging = false
                            val norm = aimNorm ?: return@detectTapGestures
                            onStrike(norm.x, norm.y, charge.value)
                        }
                    }
                },
            contentAlignment = Alignment.Center
        ) {
            val concrete = rememberAssetBitmap(ARENA_TABLE_PATH, 1000)
            if (concrete != null) {
                Image(concrete, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alpha = 0.92f)
            }
            Box(Modifier.fillMaxSize().background(Color(0x14FFF6E0)))

            Pog(target, targetSize, rotation = targetRotation, elevation = 8.dp)

            aim?.let { mark -> AimMark(offset = mark, radiusPx = 22f) }

            if (attacker != null) {
                Box(
                    Modifier
                        .align(Alignment.BottomStart)
                        .padding(10.dp)
                ) {
                    Pog(attacker, 54.dp, elevation = 4.dp)
                }
            }

            Surface(
                shape = RoundedCornerShape(50),
                color = Color(0xE6FBF5E7),
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 10.dp)
            ) {
                Text(
                    message ?: defaultHint,
                    fontSize = 12.sp,
                    color = Paper.inkSoft,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                )
            }
        }
        Spacer(Modifier.height(4.dp))
        Text(
            "点目标卡边缘 → 指针往返 → 进金区再点一次",
            fontSize = 10.5.sp,
            color = Paper.muted
        )
    }
}

@Composable
private fun MatchLineup(match: MatchState, getCard: (String) -> Card?) {
    val defenses = match.records.filter { !it.isPlayer }
    PaperPanel {
        Text("三张出战卡", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
        Spacer(Modifier.height(8.dp))
        match.player.forEachIndexed { index, id ->
            val card = getCard(id) ?: return@forEachIndexed
            val defense = defenses.getOrNull(index)
            val status = when {
                defense != null && defense.flipped -> "对手赢走"
                defense != null -> "已保留"
                index == match.round -> "本轮出战"
                else -> "待出战"
            }
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Pog(card, 40.dp, elevation = 1.dp, locked = status == "对手赢走")
                Spacer(Modifier.width(8.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        card.name,
                        fontSize = 12.5.sp,
                        color = if (status == "对手赢走") Paper.muted else Paper.ink,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(status, fontSize = 10.5.sp, color = Paper.muted)
                }
            }
        }
    }
}

@Composable
private fun MatchRecords(match: MatchState, getCard: (String) -> Card?) {
    PaperPanel {
        Text("本局记录", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
        Spacer(Modifier.height(8.dp))
        if (match.records.isEmpty()) {
            Text("还没有人出手。", fontSize = 12.sp, color = Paper.muted)
        }
        match.records.forEachIndexed { index, record ->
            val name = getCard(record.target)?.name ?: record.target
            Text(
                "${index + 1}. ${if (record.isPlayer) "你" else "电脑"}${if (record.flipped) "拍翻" else "没拍翻"}「$name」",
                fontSize = 12.sp,
                color = if (record.flipped) Paper.ink else Paper.muted,
                modifier = Modifier.padding(vertical = 2.dp)
            )
        }
    }
}

@Composable
private fun ChooseArena(
    vm: GameViewModel,
    ui: UiState,
    wager: MutableList<String>,
    modifier: Modifier,
    onStart: () -> Unit,
    onNavigate: (Screen) -> Unit
) {
    val save = ui.save ?: return
    val owned = ui.cards.filter { save.cardsOf(it.id) > 0 }
    val copies = owned.sumOf { save.cardsOf(it.id) }

    Column(modifier.fillMaxWidth()) {
        PaperPanel(Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("已选 ${wager.size} / 3", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
                Spacer(Modifier.width(10.dp))
                Text("持有 ${owned.size} 种 · 可出战 $copies 张", fontSize = 12.sp, color = Paper.muted)
                Spacer(Modifier.weight(1f))
                ActionButton("清空选择", { wager.clear() }, secondary = true)
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for (index in 0 until 3) {
                    val id = wager.getOrNull(index)
                    val card = vm.card(id)
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        if (card == null) {
                            EmptySlot("经典", 62.dp)
                        } else {
                            Box(
                                Modifier.clickable {
                                    if (index < wager.size) wager.removeAt(index)
                                }
                            ) {
                                Pog(card, 62.dp, elevation = 2.dp)
                            }
                        }
                        Text(
                            if (card == null) "第 ${index + 1} 张待选" else "第 ${index + 1} 张",
                            fontSize = 10.5.sp,
                            color = Paper.muted
                        )
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ActionButton("开局拍卡", onStart, enabled = wager.size == 3)
                ActionButton("去小卖部", { onNavigate(Screen.SHOP) }, secondary = true)
            }
        }
        Spacer(Modifier.height(10.dp))
        if (owned.isEmpty()) {
            PaperPanel(Modifier.fillMaxWidth()) {
                Text(
                    "还没有可出战的圆卡。先去小卖部买一包，或借卡练习。",
                    fontSize = 12.5.sp,
                    color = Paper.muted
                )
            }
        } else {
            LazyVerticalGrid(
                columns = GridCells.Adaptive(96.dp),
                modifier = Modifier.fillMaxWidth().weight(1f),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                items(owned, key = { it.id }) { card ->
                    val count = save.cardsOf(card.id)
                    val used = wager.count { it == card.id }
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .clip(RoundedCornerShape(14.dp))
                            .background(if (used > 0) Color(0xFFEFF4E4) else Color.Transparent)
                            .clickable {
                                when {
                                    used > 0 -> wager.remove(card.id)
                                    wager.size < 3 && used < count -> wager.add(card.id)
                                }
                            }
                            .padding(vertical = 6.dp)
                    ) {
                        Box {
                            Pog(card, 84.dp, elevation = 2.dp)
                            if (used > 0) {
                                Surface(
                                    shape = CircleShape,
                                    color = Paper.green,
                                    modifier = Modifier.align(Alignment.TopEnd)
                                ) {
                                    Text(
                                        used.toString(),
                                        color = Color.White,
                                        fontSize = 10.sp,
                                        modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(
                            card.name,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = Paper.ink,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.fillMaxWidth(),
                            textAlign = TextAlign.Center
                        )
                        Text(
                            if (used > 0) "已选 $used / $count" else "持有 $count · ${card.tier}",
                            fontSize = 10.sp,
                            color = Paper.muted,
                            maxLines = 1,
                            modifier = Modifier.fillMaxWidth(),
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MatchResult(
    vm: GameViewModel,
    match: MatchState,
    expanded: Boolean,
    modifier: Modifier,
    onAgain: () -> Unit,
    onNavigate: (Screen) -> Unit
) {
    val wins = match.records.count { it.isPlayer && it.flipped }
    val losses = match.records.count { !it.isPlayer && it.flipped }
    Column(modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
        PaperPanel(Modifier.fillMaxWidth()) {
            Text("本局结束", fontSize = 20.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.height(4.dp))
            Text("赢 $wins 张 · 输 $losses 张", fontSize = 14.sp, color = Paper.inkSoft)
            Text("获得 1 枚零花钱", fontSize = 12.sp, color = Paper.muted)
            Spacer(Modifier.height(12.dp))
            if (expanded) {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Box(Modifier.weight(1f)) { MatchLineup(match) { vm.card(it) } }
                    Box(Modifier.weight(1f)) { MatchRecords(match) { vm.card(it) } }
                }
            } else {
                MatchLineup(match) { vm.card(it) }
                Spacer(Modifier.height(10.dp))
                MatchRecords(match) { vm.card(it) }
            }
            Spacer(Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ActionButton("再来一局", onAgain)
                ActionButton("回小卖部", { onNavigate(Screen.SHOP) }, secondary = true)
                ActionButton("翻卡册", { onNavigate(Screen.ALBUM) }, secondary = true)
            }
        }
    }
}
