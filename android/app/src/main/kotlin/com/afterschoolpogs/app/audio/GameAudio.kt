package com.afterschoolpogs.app.audio

import android.content.Context
import android.media.MediaPlayer

/**
 * 背景音乐。网页版有三轨，安卓 assets 只带了 shop / open 两轨，
 * 拆包桌和拍卡场共用 open.mp3。
 */
class GameAudio(context: Context) {

    private val appContext = context.applicationContext
    private var player: MediaPlayer? = null
    private var current: String? = null
    private var muted = false

    fun setMuted(value: Boolean) {
        muted = value
        player?.setVolume(
            if (value) 0f else VOLUME,
            if (value) 0f else VOLUME
        )
        if (value) stop()
    }

    fun play(track: String) {
        if (muted) {
            current = track
            stop()
            return
        }
        if (current == track && player != null) return
        stop()
        player = runCatching {
            MediaPlayer().apply {
                appContext.assets.openFd("audio/$track.mp3").use { descriptor ->
                    setDataSource(descriptor.fileDescriptor, descriptor.startOffset, descriptor.length)
                }
                isLooping = true
                setVolume(VOLUME, VOLUME)
                prepare()
                start()
            }
        }.getOrNull()
        current = track
    }

    fun stop() {
        player?.let { runCatching { it.stop() } }
        player?.release()
        player = null
    }

    fun release() {
        stop()
        current = null
    }

    private companion object {
        const val VOLUME = 0.45f
    }
}
