package com.afterschoolpogs.app.data

import kotlinx.serialization.Serializable

/**
 * 一张圆卡。字段与网页版 `实物圆卡重绘/manifest.json` 保持一致，
 * 安卓端复用同一份 cards.json（已拷入 assets）。
 */
@Serializable
data class Card(
    val id: String,
    val name: String,
    val tier: String = "经典",
    val stars: Int = 0,
    val attack: Int = 0,
    val defense: Int = 0,
    val displayScale: Float = 1f,
    val world: String = "其他主题",
    val file: String,
    val faction: String = ""
) {
    val assetPath: String get() = "cards/$file"

    val isBig: Boolean get() = displayScale > 1.001f

    /** 阵营缺失时按名字兜底，与网页 init() 的推断一致。 */
    val side: String
        get() = when {
            faction.isNotBlank() -> faction
            name.contains("僵尸") -> "僵尸"
            else -> "植物"
        }
}

@Serializable
data class CardManifest(val cards: List<Card> = emptyList())

object Tier {
    const val CLASSIC = "经典"
    const val RARE = "稀有"
    const val ULTIMATE = "究极"
    const val BLACK_GOLD = "黑金"
    const val CHAMPION = "勇士"

    val all = listOf(CLASSIC, RARE, ULTIMATE, BLACK_GOLD, CHAMPION)

    fun rank(tier: String): Int = all.indexOf(tier).coerceAtLeast(0)
}

object Worlds {
    val order = listOf(
        "神秘埃及", "海盗港湾", "狂野西部", "功夫世界", "未来世界",
        "黑暗时代", "巨浪沙滩", "冰河世界", "摩登世界", "神秘遗迹", "其他主题"
    )

    fun sorted(worlds: Collection<String>): List<String> =
        worlds.distinct().sortedBy { world ->
            val index = order.indexOf(world)
            if (index >= 0) index else order.size
        }
}
