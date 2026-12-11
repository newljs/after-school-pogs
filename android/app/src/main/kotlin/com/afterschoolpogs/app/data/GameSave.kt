package com.afterschoolpogs.app.data

import kotlinx.serialization.Serializable

/**
 * 存档模型。字段与网页版 `after-school-pogs-v1` 一一对应，
 * 只是把 JS 的对象改成了 Kotlin 的可变集合，便于引擎原地修改。
 */
@Serializable
class GameSave(
    var version: Int = 1,
    var coins: Int = 3,
    var boxNumber: Int = 1,
    var boxDay: Int = 0,
    var poolVersion: String = "",
    var box: MutableList<BoxPack> = mutableListOf(),
    var owned: MutableMap<String, Int> = mutableMapOf(),
    var pending: PendingPack? = null,
    var match: MatchState? = null,
    var practiceReward: Boolean = false,
    var packsOpened: Int = 0,
    var won: Int = 0,
    var lost: Int = 0,
    var muted: Boolean = false
) {
    fun cardsOf(id: String): Int = owned[id] ?: 0
}

@Serializable
class BoxPack(
    var bought: Boolean = false,
    var cards: MutableList<String> = mutableListOf()
)

@Serializable
class PendingPack(
    var slot: Int = 0,
    var cards: MutableList<String> = mutableListOf(),
    var opened: Boolean = false,
    var revealed: MutableList<Int> = mutableListOf(),
    /** 槽位 -> 这是该卡的第几张，翻面时显示「首次收集 / 第 N 张」。 */
    var receipt: MutableMap<String, Int> = mutableMapOf()
) {
    fun receiptOf(slot: Int): Int = receipt[slot.toString()] ?: 0
}

@Serializable
class MatchState(
    var player: MutableList<String> = mutableListOf(),
    var enemy: MutableList<String> = mutableListOf(),
    var turn: Int = 0,
    var records: MutableList<StrikeRecord> = mutableListOf()
) {
    val isFinished: Boolean get() = turn >= 6
    val round: Int get() = (turn / 2).coerceAtMost(2)
    val isPlayerTurn: Boolean get() = turn % 2 == 0
}

@Serializable
class StrikeRecord(
    var isPlayer: Boolean = false,
    var flipped: Boolean = false,
    var target: String = ""
)

data class StrikeResult(
    val flip: Boolean,
    val hit: Boolean,
    val label: String
)
