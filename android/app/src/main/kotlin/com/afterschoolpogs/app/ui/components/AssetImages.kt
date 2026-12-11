package com.afterschoolpogs.app.ui.components

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * assets 里的卡面按 id 命名（纯 ASCII），绕开 aapt2 在 Windows 下
 * 打不开中文文件名的问题；这里直接按路径解码，并做下采样 + 内存缓存。
 */
private val bitmapCache = object : LruCache<String, Bitmap>(40 * 1024 * 1024) {
    override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
}

fun loadAssetBitmap(context: Context, path: String, maxSizePx: Int): Bitmap? {
    if (maxSizePx <= 0) return null
    val key = "$path@$maxSizePx"
    bitmapCache.get(key)?.let { return it }
    val bitmap = runCatching {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.assets.open(path).use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        val longest = maxOf(bounds.outWidth, bounds.outHeight)
        while (longest / (sample * 2) >= maxSizePx && sample < 16) sample *= 2
        val options = BitmapFactory.Options().apply {
            inSampleSize = sample
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        context.assets.open(path).use { BitmapFactory.decodeStream(it, null, options) }
    }.getOrNull()
    if (bitmap != null) bitmapCache.put(key, bitmap)
    return bitmap
}

@Composable
fun rememberAssetBitmap(path: String?, maxSizePx: Int): ImageBitmap? {
    if (path == null || maxSizePx <= 0) return null
    val context = LocalContext.current
    val state = produceState<ImageBitmap?>(initialValue = null, path, maxSizePx) {
        value = withContext(Dispatchers.IO) {
            loadAssetBitmap(context, path, maxSizePx)?.asImageBitmap()
        }
    }
    return state.value
}

const val CARD_BACK_PATH = "back/card-back.png"
const val PACK_BAG_PATH = "pack/pack-front.png"
const val PACK_BOX_PATH = "pack/box-open.png"
const val SHOP_TABLE_PATH = "scenes/shop-table.jpg"
const val ARENA_TABLE_PATH = "scenes/arena-concrete.jpg"
const val ALBUM_TABLE_PATH = "scenes/album-open.png"
