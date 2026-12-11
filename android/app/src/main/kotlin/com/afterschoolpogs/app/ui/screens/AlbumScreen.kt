package com.afterschoolpogs.app.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.afterschoolpogs.app.data.Card
import com.afterschoolpogs.app.data.Tier
import com.afterschoolpogs.app.data.Worlds
import com.afterschoolpogs.app.ui.GameViewModel
import com.afterschoolpogs.app.ui.UiState
import com.afterschoolpogs.app.ui.components.ActionButton
import com.afterschoolpogs.app.ui.components.ALBUM_TABLE_PATH
import com.afterschoolpogs.app.ui.components.FilterPill
import com.afterschoolpogs.app.ui.components.PaperPanel
import com.afterschoolpogs.app.ui.components.Pog
import com.afterschoolpogs.app.ui.components.SectionHeading
import com.afterschoolpogs.app.ui.components.StatBox
import com.afterschoolpogs.app.ui.components.TierTag
import com.afterschoolpogs.app.ui.components.rememberAssetBitmap
import com.afterschoolpogs.app.ui.theme.Paper
import androidx.compose.foundation.Image
import androidx.compose.ui.layout.ContentScale

private val FACTIONS = listOf("全部", "植物", "僵尸")
private val STATUSES = listOf("全部", "已收集", "未收集")

@Composable
fun AlbumScreen(vm: GameViewModel, ui: UiState, expanded: Boolean) {
    val save = ui.save ?: return
    val cards = ui.cards

    var faction by rememberSaveable { mutableStateOf("全部") }
    var tier by rememberSaveable { mutableStateOf("全部") }
    var status by rememberSaveable { mutableStateOf("全部") }
    var world by rememberSaveable { mutableStateOf("全部") }
    var query by rememberSaveable { mutableStateOf("") }
    var detailId by rememberSaveable { mutableStateOf<String?>(null) }

    val ownedCount = cards.count { save.cardsOf(it.id) > 0 }
    val filtered = cards.filter { card ->
        (faction == "全部" || card.side == faction) &&
            (tier == "全部" || card.tier == tier) &&
            when (status) {
                "已收集" -> save.cardsOf(card.id) > 0
                "未收集" -> save.cardsOf(card.id) == 0
                else -> true
            } &&
            (query.isBlank() || card.name.contains(query.trim(), ignoreCase = true))
    }
    val shown = if (world == "全部") filtered else filtered.filter { it.world == world }
    val detail: Card? = if (detailId == null) null else cards.firstOrNull { it.id == detailId }

    Box(Modifier.fillMaxSize()) {
        val table = rememberAssetBitmap(ALBUM_TABLE_PATH, 1400)
        if (table != null) {
            Image(table, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alpha = 0.22f)
        }
        Column(
            Modifier
                .fillMaxSize()
                .padding(horizontal = if (expanded) 26.dp else 14.dp, vertical = 8.dp)
        ) {
            SectionHeading(
                "我的卡册",
                "已收集 $ownedCount / ${cards.size} 种圆卡。",
                trailing = {
                    FilterPill("全部世界", world == "全部") { world = "全部" }
                }
            )
            Spacer(Modifier.height(10.dp))

            if (expanded) {
                Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    FilterRail(
                        modifier = Modifier.width(232.dp).fillMaxHeight(),
                        cards = cards,
                        saveOwned = { id -> save.cardsOf(id) },
                        faction = faction, tier = tier, status = status, world = world,
                        query = query,
                        onQuery = { query = it },
                        onFaction = { faction = it },
                        onTier = { tier = it },
                        onStatus = { status = it },
                        onWorld = { world = it }
                    )
                    Column(Modifier.weight(1f)) {
                        AlbumGrid(
                            cards = shown,
                            ownedOf = { id -> save.cardsOf(id) },
                            selectedId = detailId,
                            onSelect = { detailId = it },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    if (detail != null) {
                        DetailPanel(
                            card = detail,
                            count = save.cardsOf(detail.id),
                            modifier = Modifier.width(320.dp).fillMaxHeight(),
                            onClose = { detailId = null }
                        )
                    }
                }
            } else {
                CompactFilters(
                    cards = cards,
                    faction = faction, tier = tier, status = status, world = world, query = query,
                    onQuery = { query = it },
                    onFaction = { faction = it },
                    onTier = { tier = it },
                    onStatus = { status = it },
                    onWorld = { world = it }
                )
                Spacer(Modifier.height(8.dp))
                AlbumGrid(
                    cards = shown,
                    ownedOf = { id -> save.cardsOf(id) },
                    selectedId = detailId,
                    onSelect = { detailId = it },
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }

    if (!expanded && detail != null) {
        AlertDialog(
            onDismissRequest = { detailId = null },
            title = { Text(detail.name, fontSize = 18.sp, fontWeight = FontWeight.Medium) },
            text = {
                Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState())) {
                    DetailBody(detail, save.cardsOf(detail.id), bigSize = 168.dp)
                }
            },
            confirmButton = {
                TextButton(onClick = { detailId = null }) { Text("收起") }
            },
            containerColor = Paper.card
        )
    }
}

@Composable
private fun AlbumGrid(
    cards: List<Card>,
    ownedOf: (String) -> Int,
    selectedId: String?,
    onSelect: (String) -> Unit,
    modifier: Modifier
) {
    if (cards.isEmpty()) {
        PaperPanel(modifier = modifier.fillMaxWidth()) {
            Text("没有符合条件的圆卡。", fontSize = 13.sp, color = Paper.muted)
        }
        return
    }
    LazyVerticalGrid(
        columns = GridCells.Adaptive(96.dp),
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        items(cards, key = { it.id }) { card ->
            AlbumCell(
                card = card,
                count = ownedOf(card.id),
                selected = card.id == selectedId,
                onClick = { onSelect(card.id) }
            )
        }
    }
}

@Composable
private fun AlbumCell(card: Card, count: Int, selected: Boolean, onClick: () -> Unit) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) Color(0xFFEFF4E4) else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(vertical = 6.dp, horizontal = 4.dp)
    ) {
        Box {
            Pog(card, 84.dp, locked = count == 0, elevation = 2.dp)
            if (count > 1) {
                Surface(
                    shape = RoundedCornerShape(50),
                    color = Color(0xE61B2A1F),
                    modifier = Modifier.align(Alignment.TopEnd)
                ) {
                    Text(
                        "×$count",
                        color = Color.White,
                        fontSize = 10.sp,
                        modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                    )
                }
            }
        }
        Spacer(Modifier.height(5.dp))
        Text(
            card.name,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium,
            color = if (count > 0) Paper.ink else Paper.muted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.fillMaxWidth(),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center
        )
        Text(
            if (count > 0) card.tier else "${card.tier} · 未收集",
            fontSize = 10.sp,
            color = Paper.muted,
            maxLines = 1,
            modifier = Modifier.fillMaxWidth(),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center
        )
    }
}

@Composable
private fun FilterRail(
    modifier: Modifier,
    cards: List<Card>,
    saveOwned: (String) -> Int,
    faction: String,
    tier: String,
    status: String,
    world: String,
    query: String,
    onQuery: (String) -> Unit,
    onFaction: (String) -> Unit,
    onTier: (String) -> Unit,
    onStatus: (String) -> Unit,
    onWorld: (String) -> Unit
) {
    val worlds = Worlds.sorted(cards.map { it.world })
    Column(modifier.verticalScroll(rememberScrollState())) {
        OutlinedTextField(
            value = query,
            onValueChange = onQuery,
            placeholder = { Text("搜卡名", fontSize = 13.sp) },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))
        FilterGroupLabel("阵营")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FACTIONS.forEach { item ->
                FilterPill(item, faction == item) { onFaction(item) }
            }
        }
        Spacer(Modifier.height(12.dp))
        FilterGroupLabel("等级")
        listOf(listOf("全部", Tier.CLASSIC, Tier.RARE), listOf(Tier.ULTIMATE, Tier.BLACK_GOLD, Tier.CHAMPION))
            .forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    row.forEach { item -> FilterPill(item, tier == item) { onTier(item) } }
                }
                Spacer(Modifier.height(6.dp))
            }
        Spacer(Modifier.height(6.dp))
        FilterGroupLabel("状态")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            STATUSES.forEach { item ->
                FilterPill(item, status == item) { onStatus(item) }
            }
        }
        Spacer(Modifier.height(12.dp))
        FilterGroupLabel("世界")
        WorldRow("全部", world == "全部") { onWorld("全部") }
        worlds.forEach { item ->
            val total = cards.count { it.world == item }
            val owned = cards.count { it.world == item && saveOwned(it.id) > 0 }
            WorldRow("$item  $owned/$total", world == item) { onWorld(item) }
        }
    }
}

@Composable
private fun FilterGroupLabel(text: String) {
    Text(
        text,
        fontSize = 11.sp,
        color = Paper.muted,
        modifier = Modifier.padding(bottom = 6.dp)
    )
}

@Composable
private fun WorldRow(text: String, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) Color(0xFFEAF2DB) else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text,
            fontSize = 12.5.sp,
            color = if (selected) Paper.green else Paper.inkSoft,
            fontWeight = if (selected) FontWeight.Medium else FontWeight.Normal
        )
    }
}

@Composable
private fun CompactFilters(
    cards: List<Card>,
    faction: String,
    tier: String,
    status: String,
    world: String,
    query: String,
    onQuery: (String) -> Unit,
    onFaction: (String) -> Unit,
    onTier: (String) -> Unit,
    onStatus: (String) -> Unit,
    onWorld: (String) -> Unit
) {
    val worlds = Worlds.sorted(cards.map { it.world })
    Column {
        OutlinedTextField(
            value = query,
            onValueChange = onQuery,
            placeholder = { Text("搜卡名", fontSize = 13.sp) },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FACTIONS.forEach { item -> FilterPill(item, faction == item) { onFaction(item) } }
            Spacer(Modifier.width(6.dp))
            listOf("全部", Tier.CLASSIC, Tier.RARE, Tier.ULTIMATE, Tier.BLACK_GOLD, Tier.CHAMPION).forEach { item ->
                FilterPill(item, tier == item) { onTier(item) }
            }
            Spacer(Modifier.width(6.dp))
            STATUSES.forEach { item -> FilterPill(item, status == item) { onStatus(item) } }
        }
        Spacer(Modifier.height(6.dp))
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FilterPill("全部", world == "全部") { onWorld("全部") }
            worlds.forEach { item -> FilterPill(item, world == item) { onWorld(item) } }
        }
    }
}

@Composable
private fun DetailPanel(card: Card, count: Int, modifier: Modifier, onClose: () -> Unit) {
    PaperPanel(modifier = modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(card.name, fontSize = 18.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
                Text(
                    "${card.tier}${if (card.isBig) "大卡" else ""} · 已有 $count 张",
                    fontSize = 12.sp,
                    color = Paper.muted
                )
            }
            TextButton(onClick = onClose) { Text("收起") }
        }
        Spacer(Modifier.height(12.dp))
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            DetailBody(card, count, bigSize = 220.dp)
        }
    }
}

@Composable
private fun DetailBody(card: Card, count: Int, bigSize: androidx.compose.ui.unit.Dp) {
    val rotation = remember { Animatable(0f) }
    var back by remember { mutableStateOf(false) }
    LaunchedEffect(back) {
        rotation.animateTo(if (back) 180f else 0f, tween(460, easing = FastOutSlowInEasing))
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        Pog(card, bigSize, back = false, locked = count == 0, rotation = rotation.value)
        Spacer(Modifier.height(10.dp))
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            TierTag(card.tier)
            Text(card.side, fontSize = 12.sp, color = Paper.muted)
            Text(card.world, fontSize = 12.sp, color = Paper.muted)
        }
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatBox("星级", "${card.stars} 星")
            StatBox("攻击力", card.attack.toString())
            StatBox("防御力", card.defense.toString())
        }
        Spacer(Modifier.height(12.dp))
        if (count == 0) {
            Text("还没收集到这张，去拆包或赢卡场试试。", fontSize = 12.sp, color = Paper.muted)
        } else {
            ActionButton(if (back) "看正面" else "看卡背", { back = !back }, secondary = true)
        }
    }
}
