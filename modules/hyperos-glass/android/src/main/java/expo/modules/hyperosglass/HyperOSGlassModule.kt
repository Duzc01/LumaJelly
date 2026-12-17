package expo.modules.hyperosglass

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class HyperOSGlassModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HyperOSGlass")

    Function("getCapability") {
      val context = appContext.reactContext ?: return@Function HyperOSGlassCapability.NONE.jsName
      HyperOSGlassController.detectCapability(context).jsName
    }

    View(HyperOSGlassView::class) {
      Events("onModeChange")

      Prop("cornerRadius") { view: HyperOSGlassView, radiusDp: Float ->
        view.setCornerRadius(radiusDp)
      }

      Prop("blurRadius") { view: HyperOSGlassView, radiusDp: Float ->
        view.setBlurRadius(radiusDp)
      }

      Prop("tintColor") { view: HyperOSGlassView, colorString: String ->
        view.setTintColor(colorString)
      }

      Prop("refractionIor") { view: HyperOSGlassView, ior: Float ->
        view.setRefractionIor(ior)
      }

      Prop("lightIntensity") { view: HyperOSGlassView, intensity: Float ->
        view.setLightIntensity(intensity)
      }

      Prop("preferLiquidGlass") { view: HyperOSGlassView, prefer: Boolean ->
        view.setPreferLiquidGlass(prefer)
      }
    }
  }
}
