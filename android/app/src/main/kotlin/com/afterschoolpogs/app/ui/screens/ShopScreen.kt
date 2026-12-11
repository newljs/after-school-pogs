package com.afterschoolpogs.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.afterschoolpogs.app.data.GameSave
import com.afterschoolpogs.app.data.Tier
import com.afterschoolpogs.app.ui.GameViewModel
import com.afterschoolpogs.app.ui.Screen
import com.afterschoolpogs.app.ui.UiState
import com.afterschoolpogs.app.ui.components.ActionButton
import com.afterschoolpogs.app.ui.components.CoinDisc
import com.afterschoolpogs.app.ui.components.PACK_BAG_PATH
import com.afterschoolpogs.app.ui.components.PACK_BOX_PATH
import com.afterschoolpogs.app.ui.components.PaperPanel
import com.afterschoolpogs.app.ui.components.Pog
import com.afterschoolpogs.app.ui.components.SectionHeading
import com.afterschoolpogs.app.ui.components.SHOP_TABLE_PATH
import com.afterschoolpogs.app.ui.components.TierTag
import com.afterschoolpogs.app.ui.components.rememberAssetBitmap
import com.afterschoolpogs.app.ui.theme.Paper
import com.afterschoolpogs.app.ui.theme.tierStyle

@Composable
fun ShopScreen(
    vm: GameViewModel,
    ui: UiState,
    expanded: Boolean,
    onNavigate: (Screen) -> Unit,
    onReset: () -> Unit
) {
    val save = ui.save ?: return
    val cards = ui.cards
    var selected by remember(save.boxDay, save.boxNumber) {
        mutableIntStateOf(save.box.indexOfFirst { !it.bought }.coerceAtLeast(0))
    }
    var oddsDialog by remember { mutableStateOf(false) }

    val remaining = save.box.count { !it.bought }
    val pending = save.pending != null

    // 拆完包回来、或刚买走一包时，光标自动落到下一包没卖掉的卡上
    LaunchedEffect(save.pending, ui.revision) {
        if (save.pending == null) {
            val next = save.box.indexOfFirst { !it.bought }
            if (next >= 0 && save.box.getOrNull(selected)?.bought != false) {
                selected = next
            }
        }
    }
    val ownedKinds = cards.count { save.cardsOf(it.id) > 0 }

    val buy: () -> Unit = {
        if (pending) {
            onNavigate(Screen.OPEN)
        } else if (vm.buyPack(selected)) {
            onNavigate(Screen.OPEN)
        }
    }

    Box(Modifier.fillMaxSize()) {
        val table = rememberAssetBitmap(SHOP_TABLE_PATH, 1600)
        if (table != null) {
            Image(table, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alpha = 0.4f)
        }
        Column(
            Modifier
                .fillMaxSize()
                .padding(horizontal = if (expanded) 26.dp else 14.dp, vertical = 8.dp)
        ) {
            SectionHeading(
                "小卖部",
                "每天只卖一盒，卖完明天再来。",
                trailing = {
                    ActionButton("卡池与规则", { oddsDialog = true }, secondary = true)
                }
            )
            Spacer(Modifier.height(10.dp))
            if (expanded) {
                Row(
                    Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Column(
                        Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        ShopHero(save, remaining, selected, pending, compact = false, onBuy = buy)
                        Shelf(save, selected, Modifier.weight(1f)) { selected = it }
                    }
                    Column(
                        Modifier
                            .width(304.dp)
                            .fillMaxHeight()
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        AlbumSummary(save, cards, ownedKinds, onNavigate)
                        ArenaTeaser(onNavigate)
                        TextButton(onClick = onReset, modifier = Modifier.fillMaxWidth()) {
                            Text("重置存档", fontSize = 12.sp, color = Paper.muted)
                        }
                    }
                }
            } else {
                ShopHero(save, remaining, selected, pending, compact = true, onBuy = buy)
                Spacer(Modifier.height(10.dp))
                Shelf(save, selected, Modifier.weight(1f)) { selected = it }
                BuyBar(save, remaining, selected, pending, onBuy = buy)
            }
        }
    }

    if (oddsDialog) {
        AlertDialog(
            onDismissRequest = { oddsDialog = false },
            title = { Text("卡池与规则") },
            text = {
                Column {
                    Text(
                        "每包 5 张：经典 + 随机 + 经典 + 稀有 + 随机，保底 2 张经典、1 张稀有。",
                        fontSize = 13.sp,
                        color = Paper.inkSoft
                    )
                    Spacer(Modifier.height(12.dp))
                    listOf(
                        Tier.CLASSIC to "60%",
                        Tier.RARE to "25%",
                        Tier.ULTIMATE to "10%",
                        Tier.BLACK_GOLD to "4%",
                        Tier.CHAMPION to "1%"
                    ).forEach { (tier, rate) ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            TierTag(tier)
                            Spacer(Modifier.width(8.dp))
                            Text(rate, fontSize = 13.sp, color = Paper.inkSoft)
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(
                        "勇士大卡占一个卡位，摆出来比小卡大 28%。每包 1 枚零花钱，每天零点补一盒 40 包。",
                        fontSize = 12.sp,
                        color = Paper.muted
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = { oddsDialog = false }) { Text("知道了") }
            },
            containerColor = Paper.card
        )
    }
}

@Composable
private fun ShopHero(
    save: GameSave,
    remaining: Int,
    selected: Int,
    pending: Boolean,
    compact: Boolean,
    onBuy: () -> Unit
) {
    val box = rememberAssetBitmap(PACK_BOX_PATH, 520)
    val bag = rememberAssetBitmap(PACK_BAG_PATH, 380)
    val picked = save.box.getOrNull(selected)
    val number = (selected + 1).toString().padStart(2, '0')

    val status = when {
        pending -> "第 ${(save.pending?.slot ?: 0) + 1} 包等你拆"
        remaining == 0 -> "明天再来，新的一盒零点上架。"
        picked != null && !picked.bought -> "已选第 $number 包" + if (selected == 0 && save.boxNumber == 1) " · 新手包" else ""
        else -> "从下方卡盒挑一包"
    }
    val label = when {
        pending -> "继续拆包"
        remaining == 0 -> "今日售罄"
        save.coins < 1 -> "零花钱不足"
        else -> "买下这包"
    }
    val enabled = pending || (remaining > 0 && save.coins >= 1 && picked != null && !picked.bought)

    PaperPanel(padding = androidx.compose.foundation.layout.PaddingValues(20.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("时空圆卡", fontSize = 11.sp, color = Paper.muted)
                Spacer(Modifier.height(4.dp))
                Text(
                    "今天拆\n哪一包？",
                    fontSize = if (compact) 22.sp else 26.sp,
                    lineHeight = if (compact) 27.sp else 32.sp,
                    fontWeight = FontWeight.Medium,
                    color = Paper.ink
                )
                Spacer(Modifier.height(6.dp))
                Text("40 包/盒 · 5 张/包", fontSize = 12.5.sp, color = Paper.inkSoft)
                Spacer(Modifier.height(12.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    ActionButton(label, onBuy, enabled = enabled)
                    if (!pending) {
                        Spacer(Modifier.width(10.dp))
                        CoinDisc(20.dp)
                        Spacer(Modifier.width(4.dp))
                        Text("1", fontSize = 13.sp, color = Paper.inkSoft)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text(status, fontSize = 12.sp, color = Paper.muted)
            }
            if (!compact) {
                Box(Modifier.width(210.dp).height(190.dp), contentAlignment = Alignment.Center) {
                    if (box != null) {
                        Image(
                            box, null,
                            Modifier.fillMaxHeight(0.9f).width(150.dp),
                            contentScale = ContentScale.Fit
                        )
                    }
                    if (bag != null) {
                        Image(
                            bag, null,
                            Modifier
                                .align(Alignment.BottomEnd)
                                .height(120.dp)
                                .width(84.dp),
                            contentScale = ContentScale.Fit
                        )
                    }
                }
            } else if (bag != null) {
                Image(
                    bag, null,
                    Modifier.width(64.dp).height(96.dp),
                    contentScale = ContentScale.Fit
                )
            }
        }
    }
}

@Composable
private fun Shelf(
    save: GameSave,
    selected: Int,
    modifier: Modifier,
    onSelect: (Int) -> Unit
) {
    val remaining = save.box.count { !it.bought }
    PaperPanel(modifier = modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("卡盒", fontSize = 16.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.width(8.dp))
            Text(
                "第 ${save.boxNumber} 盒 · 剩 $remaining / 40 包",
                fontSize = 12.sp,
                color = Paper.muted
            )
        }
        Spacer(Modifier.height(8.dp))
        val bag = rememberAssetBitmap(PACK_BAG_PATH, 180)
        LazyVerticalGrid(
            columns = GridCells.Adaptive(78.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth().weight(1f)
        ) {
            itemsIndexed(save.box) { index, pack ->
                PackCell(
                    bag = bag,
                    number = index + 1,
                    bought = pack.bought,
                    selected = index == selected,
                    onClick = { onSelect(index) }
                )
            }
        }
    }
}

@Composable
private fun PackCell(
    bag: ImageBitmap?,
    number: Int,
    bought: Boolean,
    selected: Boolean,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (selected) Color(0xFFF2F7E7) else Paper.card,
        border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) Paper.green else Paper.line),
        modifier = Modifier
            .clip(RoundedCornerShape(14.dp))
            .clickable(enabled = !bought, onClick = onClick)
    ) {
        Column(
            Modifier.padding(5.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(66.dp),
                contentAlignment = Alignment.Center
            ) {
                if (bag != null) {
                    Image(
                        bag, null,
                        Modifier.fillMaxSize(),
                        contentScale = ContentScale.Fit,
                        alpha = if (bought) 0.32f else 1f
                    )
                }
                if (bought) {
                    Text("已售", fontSize = 12.sp, color = Paper.muted, fontWeight = FontWeight.Medium)
                }
            }
            Spacer(Modifier.height(2.dp))
            Text(
                number.toString().padStart(2, '0'),
                fontSize = 12.sp,
                color = when {
                    bought -> Paper.muted
                    selected -> Paper.green
                    else -> Paper.inkSoft
                },
                fontWeight = if (selected) FontWeight.Medium else FontWeight.Normal
            )
        }
    }
}

@Composable
private fun BuyBar(
    save: GameSave,
    remaining: Int,
    selected: Int,
    pending: Boolean,
    onBuy: () -> Unit
) {
    val picked = save.box.getOrNull(selected)
    val number = (selected + 1).toString().padStart(2, '0')
    val label = when {
        pending -> "继续拆包"
        remaining == 0 -> "今日售罄"
        save.coins < 1 -> "零花钱不足"
        else -> "买下这包"
    }
    val enabled = pending || (remaining > 0 && save.coins >= 1 && picked != null && !picked.bought)
    Surface(
        color = Paper.card,
        shadowElevation = 6.dp,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, Paper.line),
        modifier = Modifier.fillMaxWidth().padding(top = 8.dp)
    ) {
        Row(
            Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    if (pending) "有包没拆完" else "第 $number 包",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = Paper.ink
                )
                Text(
                    if (pending) "拆完再回来买下一包" else "剩 $remaining / 40 包 · 每包 1 枚零花钱",
                    fontSize = 11.5.sp,
                    color = Paper.muted
                )
            }
            ActionButton(label, onBuy, enabled = enabled)
        }
    }
}

@Composable
private fun AlbumSummary(
    save: GameSave,
    cards: List<com.afterschoolpogs.app.data.Card>,
    ownedKinds: Int,
    onNavigate: (Screen) -> Unit
) {
    val recent = cards.filter { save.cardsOf(it.id) > 0 }.takeLast(3).reversed()
    val total = save.owned.values.sum()
    PaperPanel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("我的卡册", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.weight(1f))
            Text("$ownedKinds / ${cards.size} 种", fontSize = 12.sp, color = Paper.muted)
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            recent.forEach { card ->
                Pog(card, 56.dp, elevation = 2.dp)
            }
            if (recent.isEmpty()) {
                Text("还没有圆卡", fontSize = 12.sp, color = Paper.muted)
            }
        }
        Spacer(Modifier.height(10.dp))
        Box(
            Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(RoundedCornerShape(3.dp))
                .background(Paper.sand)
        ) {
            Box(
                Modifier
                    .fillMaxWidth(if (cards.isEmpty()) 0f else ownedKinds.toFloat() / cards.size)
                    .fillMaxHeight()
                    .background(Paper.green)
            )
        }
        Spacer(Modifier.height(8.dp))
        Text(
            if (save.packsOpened == 0) "已赠送 3 张入门圆卡" else "共 $total 张圆卡 · 拆过 ${save.packsOpened} 包",
            fontSize = 12.sp,
            color = Paper.muted
        )
        Spacer(Modifier.height(10.dp))
        ActionButton("翻开卡册", { onNavigate(Screen.ALBUM) }, secondary = true)
    }
}

@Composable
private fun ArenaTeaser(onNavigate: (Screen) -> Unit) {
    PaperPanel {
        Text("水泥拍卡场", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
        Spacer(Modifier.height(6.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            val style = tierStyle(Tier.RARE)
            Box(
                Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(style.soft)
            )
            Text(
                "借卡练习，或挑三张已收集的卡比一局。\n拍翻对手的卡就能收进卡册。",
                fontSize = 12.sp,
                lineHeight = 18.sp,
                color = Paper.inkSoft
            )
        }
        Spacer(Modifier.height(10.dp))
        ActionButton("去拍卡", { onNavigate(Screen.ARENA) }, secondary = true)
    }
}
