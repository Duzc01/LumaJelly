package expo.modules.hyperosglass

import android.annotation.SuppressLint
import android.content.Context
import android.database.ContentObserver
import android.graphics.Color
import android.graphics.Point
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import java.lang.reflect.Method
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class HyperOSGlassCapability(val jsName: String) {
  LIQUID_GLASS("liquid-glass"),
  FROSTED_BLUR("frosted-blur"),
  NONE("none"),
}

data class HyperOSGlassConfig(
  val cornerRadiusDp: Float = 32f,
  val blurRadiusDp: Float = 30f,
  val tintColor: Int = 0x662C303D,
  val refractionIor: Float = 1.78f,
  val lightIntensity: Float = 0.68f,
  val preferLiquidGlass: Boolean = true,
)

@SuppressLint("PrivateApi")
internal object HyperOSGlassController {
  private const val BLUR_SETTING = "background_blur_enable"
  private const val MAX_BLUR_RADIUS_PX = 400
  private const val DARK_BLEND_PRIMARY_COLOR = -428838800
  private const val DARK_BLEND_PRIMARY_MODE = 15
  private const val DARK_BLEND_SECONDARY_COLOR = -1726737388
  private const val DARK_BLEND_SECONDARY_MODE = 3

  private val systemPropGet: Method? by lazy {
    runCatching {
      Class.forName("android.os.SystemProperties")
        .getDeclaredMethod("get", String::class.java, String::class.java)
    }.getOrNull()
  }

  private fun getSystemProperty(key: String, defaultValue: String): String {
    return runCatching {
      (systemPropGet?.invoke(null, key, defaultValue) as? String)?.ifEmpty { defaultValue }
        ?: defaultValue
    }.getOrDefault(defaultValue)
  }

  private val osVersionCode: Int by lazy {
    getSystemProperty("ro.mi.os.version.code", "0").toIntOrNull() ?: 0
  }

  private val visualReleaseVersion: Int by lazy {
    val property = if (osVersionCode > 1) {
      "persist.sys.advanced_visual_release"
    } else {
      "persist.sys.background_blur_version"
    }
    getSystemProperty(property, "-1").toIntOrNull() ?: -1
  }

  private val blurSupported: Boolean by lazy {
    getSystemProperty("persist.sys.background_blur_supported", "false").toBoolean()
  }

  private val bionicSupported: Boolean by lazy {
    getSystemProperty("persist.sys.bionic_material_supported", "false").toBoolean()
  }

  private val blurApi: BlurApi? by lazy {
    runCatching { BlurApi() }.getOrNull()
  }

  private val glassApi: GlassApi? by lazy {
    runCatching { GlassApi() }.getOrNull()
  }

  fun detectCapability(context: Context): HyperOSGlassCapability {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      return HyperOSGlassCapability.NONE
    }
    if (osVersionCode <= 0 || !blurSupported || blurApi == null) {
      return HyperOSGlassCapability.NONE
    }
    val blurEnabled = runCatching {
      Settings.Secure.getInt(context.contentResolver, BLUR_SETTING, 0) == 1
    }.getOrDefault(false)
    if (!blurEnabled) {
      return HyperOSGlassCapability.NONE
    }
    if (bionicSupported && visualReleaseVersion >= 4 && glassApi != null) {
      return HyperOSGlassCapability.LIQUID_GLASS
    }
    return HyperOSGlassCapability.FROSTED_BLUR
  }

  fun observeBlurSetting(context: Context, onChanged: () -> Unit): () -> Unit {
    return runCatching {
      val resolver = context.contentResolver
      val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
        override fun onChange(selfChange: Boolean) {
          onChanged()
        }
      }
      resolver.registerContentObserver(
        Settings.Secure.getUriFor(BLUR_SETTING),
        false,
        observer
      )
      val unregister: () -> Unit = {
        runCatching { resolver.unregisterContentObserver(observer) }
      }
      unregister
    }.getOrDefault({})
  }

  fun apply(
    targetView: View,
    widthPx: Int,
    heightPx: Int,
    cornerRadiusPx: Float,
    config: HyperOSGlassConfig
  ): HyperOSGlassCapability {
    val capability = detectCapability(targetView.context)
    if (capability == HyperOSGlassCapability.NONE) {
      clear(targetView)
      return HyperOSGlassCapability.NONE
    }

    val blur = blurApi ?: run {
      clear(targetView)
      return HyperOSGlassCapability.NONE
    }

    val density = targetView.resources.displayMetrics.density
    val blurRadiusPx = (config.blurRadiusDp * density).roundToInt()
      .coerceIn(0, MAX_BLUR_RADIUS_PX)
    val useLiquidGlass =
      capability == HyperOSGlassCapability.LIQUID_GLASS &&
        config.preferLiquidGlass &&
        glassApi != null

    return runCatching {
      targetView.setBackgroundColor(Color.TRANSPARENT)
      blur.setMixEffectEnabled?.invoke(targetView, false)
      blur.setMiBackgroundBlurMode.invoke(targetView, 1)
      blur.setMiViewBlurMode.invoke(targetView, 1)
      blur.setMiBackgroundBlurRadius.invoke(targetView, blurRadiusPx)
      blur.setMiBackgroundBlurType?.invoke(targetView, 0)
      blur.clearMiBackgroundBlendColor?.invoke(targetView)

      if (useLiquidGlass) {
        val glass = checkNotNull(glassApi)
        val glassParams = buildCapsuleGlassParams(
          widthPx = widthPx,
          heightPx = heightPx,
          cornerRadiusPx = cornerRadiusPx,
          config = config
        )
        val smallBlurPx = (blurRadiusPx * 0.55f).roundToInt().coerceIn(8, 120)
        val largeBlurPx = (blurRadiusPx * 0.2f).roundToInt().coerceIn(4, 48)
        glass.setMiGlass.invoke(targetView, glassParams)
        glass.setMiGlassBlurRadius.invoke(targetView, smallBlurPx, largeBlurPx)
        glass.setGlassBloom?.invoke(targetView, buildCapsuleBloomParams(cornerRadiusPx, config))
        glass.setMiViewMaterialType.invoke(targetView, 1)
        targetView.invalidate()
        HyperOSGlassCapability.LIQUID_GLASS
      } else {
        applyFrostedBlend(blur, targetView)
        glassApi?.setMiViewMaterialType?.invoke(targetView, 0)
        targetView.invalidate()
        HyperOSGlassCapability.FROSTED_BLUR
      }
    }.getOrElse {
      clear(targetView)
      HyperOSGlassCapability.NONE
    }
  }

  fun clear(targetView: View) {
    val blur = blurApi
    if (blur != null) {
      runCatching { blur.setMiBackgroundBlurMode.invoke(targetView, 0) }
      runCatching { blur.setMiViewBlurMode.invoke(targetView, 0) }
      runCatching { blur.setMiBackgroundBlurRadius.invoke(targetView, 0) }
      runCatching { blur.setMiBackgroundBlurType?.invoke(targetView, 0) }
      runCatching { blur.setMixEffectEnabled?.invoke(targetView, false) }
      runCatching { blur.clearMiBackgroundBlendColor?.invoke(targetView) }
    }
    runCatching { glassApi?.setMiViewMaterialType?.invoke(targetView, 0) }
    targetView.invalidate()
  }

  private fun applyFrostedBlend(blur: BlurApi, targetView: View) {
    val setBlendColors = blur.setMiBackgroundBlendColors
    if (setBlendColors != null) {
      val blends = ArrayList<Point>(2).apply {
        add(Point(DARK_BLEND_PRIMARY_COLOR, DARK_BLEND_PRIMARY_MODE))
        add(Point(DARK_BLEND_SECONDARY_COLOR, DARK_BLEND_SECONDARY_MODE))
      }
      setBlendColors.invoke(targetView, blends)
      return
    }
    val addBlendColor = blur.addMiBackgroundBlendColor
    if (addBlendColor != null) {
      addBlendColor.invoke(targetView, DARK_BLEND_PRIMARY_COLOR, DARK_BLEND_PRIMARY_MODE)
      addBlendColor.invoke(targetView, DARK_BLEND_SECONDARY_COLOR, DARK_BLEND_SECONDARY_MODE)
    }
  }

  private fun buildCapsuleGlassParams(
    widthPx: Int,
    heightPx: Int,
    cornerRadiusPx: Float,
    config: HyperOSGlassConfig
  ): FloatArray {
    val safeMinDim = max(1f, min(widthPx, heightPx).toFloat())
    val safeCornerRadius = max(1f, min(cornerRadiusPx, safeMinDim * 0.5f))
    val edgeDepthPx = min(safeCornerRadius * 0.74f, safeMinDim * 0.46f).coerceIn(1f, 58f)
    val opticalThicknessPx = (safeCornerRadius * 2.25f).coerceIn(20f, 120f)
    val tintRed = Color.red(config.tintColor) / 255f
    val tintGreen = Color.green(config.tintColor) / 255f
    val tintBlue = Color.blue(config.tintColor) / 255f
    val tintAlpha = Color.alpha(config.tintColor) / 255f
    val light = config.lightIntensity.coerceIn(0f, 1f)
    val ior = config.refractionIor.coerceIn(1.0f, 2.5f)

    return floatArrayOf(
      0f, 0.33333334f, 0.6666667f, 1f,
      0f, 1.08f, 0f, 0.08f,
      0f, 1f, 0f,
      tintRed, tintGreen, tintBlue, 0f,
      0f, 0f, 1f, 1f,
      edgeDepthPx, 1.15f, opticalThicknessPx,
      0f, 0f, 0f,
      0f, 1f, 1f,
      light, 0f, 0.5f, 1.1764705f,
      ior, 1.05f, 0f, 0.25f,
      tintAlpha, 0f, 0f, 0f,
      0f, 0f
    )
  }

  private fun buildCapsuleBloomParams(
    cornerRadiusPx: Float,
    config: HyperOSGlassConfig
  ): FloatArray {
    val edgePx = (cornerRadiusPx * 0.62f).coerceIn(1f, 42f)
    val bloomIntensity = (config.lightIntensity * 0.58f).coerceIn(0f, 0.55f)
    return floatArrayOf(
      edgePx, 1.1f, 0f, 0.99999994f, 1f, bloomIntensity, 0f, 0.5f,
      0f, 0f, 0f, 0f
    )
  }

  private class BlurApi {
    val setMiBackgroundBlurMode: Method =
      View::class.java.getMethod("setMiBackgroundBlurMode", Int::class.javaPrimitiveType)
    val setMiBackgroundBlurRadius: Method =
      View::class.java.getMethod("setMiBackgroundBlurRadius", Int::class.javaPrimitiveType)
    val setMiViewBlurMode: Method =
      View::class.java.getMethod("setMiViewBlurMode", Int::class.javaPrimitiveType)
    val setMiBackgroundBlurType: Method? = runCatching {
      View::class.java.getMethod("setMiBackgroundBlurType", Int::class.javaPrimitiveType)
    }.getOrNull()
    val setMixEffectEnabled: Method? = runCatching {
      View::class.java.getMethod("setMixEffectEnabled", Boolean::class.javaPrimitiveType)
    }.getOrNull()
    val setMiBackgroundBlendColors: Method? = runCatching {
      View::class.java.getMethod("setMiBackgroundBlendColors", ArrayList::class.java)
    }.getOrNull()
    val addMiBackgroundBlendColor: Method? = runCatching {
      View::class.java.getMethod(
        "addMiBackgroundBlendColor",
        Int::class.javaPrimitiveType,
        Int::class.javaPrimitiveType
      )
    }.getOrNull()
    val clearMiBackgroundBlendColor: Method? = runCatching {
      View::class.java.getMethod("clearMiBackgroundBlendColor")
    }.getOrNull()
  }

  private class GlassApi {
    val setMiGlass: Method =
      View::class.java.getMethod("setMiGlass", FloatArray::class.java)
    val setMiGlassBlurRadius: Method = View::class.java.getMethod(
      "setMiGlassBlurRadius",
      Int::class.javaPrimitiveType,
      Int::class.javaPrimitiveType
    )
    val setMiViewMaterialType: Method =
      View::class.java.getMethod("setMiViewMaterialType", Int::class.javaPrimitiveType)
    val setGlassBloom: Method? = runCatching {
      View::class.java.getMethod("setGlassBloom", FloatArray::class.java)
    }.getOrNull()
  }
}
