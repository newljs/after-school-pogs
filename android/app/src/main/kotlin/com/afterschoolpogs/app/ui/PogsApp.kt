package com.afterschoolpogs.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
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
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.afterschoolpogs.app.ui.components.CoinChip
import com.afterschoolpogs.app.ui.components.Divider
import com.afterschoolpogs.app.ui.screens.AlbumScreen
import com.afterschoolpogs.app.ui.screens.ArenaScreen
import com.afterschoolpogs.app.ui.screens.OpenScreen
import com.afterschoolpogs.app.ui.screens.ShopScreen
import com.afterschoolpogs.app.ui.theme.Paper

enum class Screen(val label: String, val glyph: String) {
    SHOP("小卖部", "店"),
    ALBUM("卡册", "册"),
    ARENA("拍卡场", "拍"),
    OPEN("拆卡包", "拆")
}

@Composable
fun PogsApp(vm: GameViewModel, modifier: Modifier = Modifier) {
    val ui by vm.ui.collectAsState()
    var screenName by rememberSaveable { mutableStateOf(Screen.SHOP.name) }
    var resetDialog by remember { mutableStateOf(false) }
    val screen = Screen.valueOf(screenName)

    val config = LocalConfiguration.current
    val expanded = config.screenWidthDp >= 840

    val track = if (screen == Screen.SHOP || screen == Screen.ALBUM) "shop" else "open"
    LaunchedEffect(track) { vm.playTrack(track) }
    LaunchedEffect(Unit) {
        while (true) {
            kotlinx.coroutines.delay(60_000L)
            vm.checkRestock()
        }
    }

    val navigate: (Screen) -> Unit = { target -> screenName = target.name }

    Box(modifier.windowInsetsPadding(WindowInsets.safeDrawing)) {
        when {
            ui.loading -> LoadingScreen()
            ui.save == null -> MissingCardsScreen()
            expanded -> Row(Modifier.fillMaxSize()) {
                NavRail(current = screen, ui = ui, onSelect = navigate)
                Column(Modifier.weight(1f).fillMaxHeight()) {
                    TopBar(ui = ui, onMute = vm::toggleMute, showBrand = false)
                    Box(Modifier.weight(1f), contentAlignment = Alignment.TopCenter) {
                        Box(Modifier.widthIn(max = 1280.dp).fillMaxSize()) {
                            ScreenContent(screen, vm, ui, expanded, navigate, onReset = { resetDialog = true })
                        }
                    }
                }
            }
            else -> Column(Modifier.fillMaxSize()) {
                TopBar(ui = ui, onMute = vm::toggleMute, showBrand = true)
                Box(Modifier.weight(1f), contentAlignment = Alignment.TopCenter) {
                    Box(Modifier.widthIn(max = 820.dp).fillMaxSize()) {
                        ScreenContent(screen, vm, ui, expanded, navigate, onReset = { resetDialog = true })
                    }
                }
                BottomBar(current = screen, ui = ui, onSelect = navigate)
            }
        }
    }

    if (resetDialog) {
        AlertDialog(
            onDismissRequest = { resetDialog = false },
            title = { Text("重置存档？") },
            text = { Text("零花钱、卡册和未拆的卡包都会清空，重新从 3 枚零花钱开始。") },
            confirmButton = {
                TextButton(onClick = {
                    resetDialog = false
                    vm.resetSave()
                    navigate(Screen.SHOP)
                }) { Text("确认重置", color = Paper.red) }
            },
            dismissButton = {
                TextButton(onClick = { resetDialog = false }) { Text("再想想") }
            },
            containerColor = Paper.card
        )
    }
}

@Composable
private fun ScreenContent(
    screen: Screen,
    vm: GameViewModel,
    ui: UiState,
    expanded: Boolean,
    navigate: (Screen) -> Unit,
    onReset: () -> Unit
) {
    when (screen) {
        Screen.SHOP -> ShopScreen(vm, ui, expanded, navigate, onReset)
        Screen.OPEN -> OpenScreen(vm, ui, expanded, navigate)
        Screen.ALBUM -> AlbumScreen(vm, ui, expanded)
        Screen.ARENA -> ArenaScreen(vm, ui, expanded, navigate)
    }
}

@Composable
private fun TopBar(ui: UiState, onMute: () -> Unit, showBrand: Boolean) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (showBrand) {
            BrandMark()
            Spacer(Modifier.width(10.dp))
            Column {
                Text("放学后", fontSize = 10.sp, color = Paper.muted)
                Text("圆卡摊", fontSize = 17.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            }
        }
        Spacer(Modifier.weight(1f))
        CoinChip(ui.save?.coins ?: 0)
        Spacer(Modifier.width(8.dp))
        val muted = ui.save?.muted == true
        Surface(
            shape = CircleShape,
            color = if (muted) Paper.sand else Color(0xFFEFF3E6),
            border = BorderStroke(1.dp, Paper.line),
            modifier = Modifier
                .size(38.dp)
                .clickable(onClick = onMute)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Text(if (muted) "静" else "♪", fontSize = 15.sp, color = Paper.inkSoft)
            }
        }
    }
}

@Composable
private fun BrandMark(size: Int = 40) {
    Box(
        Modifier
            .size(size.dp)
            .clip(CircleShape)
            .background(Paper.green),
        contentAlignment = Alignment.Center
    ) {
        Text("拍", color = Color.White, fontSize = (size * 0.42f).sp, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun NavRail(current: Screen, ui: UiState, onSelect: (Screen) -> Unit) {
    Surface(color = Paper.card, modifier = Modifier.fillMaxHeight().width(104.dp)) {
        Column(
            Modifier.fillMaxHeight().padding(vertical = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            BrandMark(46)
            Spacer(Modifier.height(6.dp))
            Text("圆卡摊", fontSize = 11.sp, color = Paper.muted)
            Spacer(Modifier.height(26.dp))
            Screen.entries.filter { it != Screen.OPEN }.forEach { item ->
                val selected = current == item || (item == Screen.SHOP && current == Screen.OPEN)
                RailItem(item, selected, ui, onClick = { onSelect(item) })
                Spacer(Modifier.height(10.dp))
            }
        }
    }
}

@Composable
private fun RailItem(screen: Screen, selected: Boolean, ui: UiState, onClick: () -> Unit) {
    val pending = screen == Screen.SHOP && ui.save?.pending != null
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .width(80.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) Color(0xFFEAF2DB) else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(vertical = 12.dp)
    ) {
        Box(
            Modifier
                .size(38.dp)
                .clip(CircleShape)
                .background(if (selected) Paper.green else Paper.sand),
            contentAlignment = Alignment.Center
        ) {
            Text(
                screen.glyph,
                color = if (selected) Color.White else Paper.inkSoft,
                fontSize = 16.sp,
                fontWeight = FontWeight.Medium
            )
        }
        Spacer(Modifier.height(6.dp))
        Text(
            if (pending) "${screen.label} ·" else screen.label,
            fontSize = 11.5.sp,
            color = if (selected) Paper.green else Paper.muted
        )
    }
}

@Composable
private fun BottomBar(current: Screen, ui: UiState, onSelect: (Screen) -> Unit) {
    Surface(color = Paper.card, shadowElevation = 8.dp) {
        Column {
            Divider()
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                Screen.entries.filter { it != Screen.OPEN }.forEach { item ->
                    val selected = current == item || (item == Screen.SHOP && current == Screen.OPEN)
                    val pending = item == Screen.SHOP && ui.save?.pending != null
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .clip(RoundedCornerShape(14.dp))
                            .clickable { onSelect(item) }
                            .padding(horizontal = 22.dp, vertical = 6.dp)
                    ) {
                        Text(
                            item.glyph,
                            fontSize = 17.sp,
                            color = if (selected) Paper.green else Paper.muted,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            if (pending) "${item.label} ·" else item.label,
                            fontSize = 11.sp,
                            color = if (selected) Paper.green else Paper.muted
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun LoadingScreen() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("正在打开小卖部…", fontSize = 14.sp, color = Paper.inkSoft)
            Spacer(Modifier.height(8.dp))
            Text("第一次进入会读一遍卡池", fontSize = 12.sp, color = Paper.muted)
        }
    }
}

@Composable
private fun MissingCardsScreen() {
    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("卡池没有加载出来", fontSize = 16.sp, fontWeight = FontWeight.Medium, color = Paper.ink)
            Spacer(Modifier.height(6.dp))
            Text(
                "请确认 assets/cards.json 与 assets/cards/ 下的卡面都在 APK 里，然后重新安装。",
                fontSize = 13.sp,
                color = Paper.muted
            )
        }
    }
}
