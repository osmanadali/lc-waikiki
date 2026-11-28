// Reyon Bul — barometre eklentisi (Capacitor 6, Android)
// Kopyalayın: android/app/src/main/java/app/reyonbul/lcy2/BarometerPlugin.kt
// (paket adı capacitor.config.json'daki appId ile aynı olmalı; appId değişirse burayı da değiştirin)
// MainActivity'de kaydedin: registerPlugin(BarometerPlugin::class.java)  (super.onCreate'ten ÖNCE)
// JS: Capacitor.Plugins.Barometer.isAvailable() / start({ intervalMs }) / stop()
//     addListener("pressure", ({ hPa, relAltM, t }) => …)
package app.reyonbul.lcy2

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.SystemClock
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "Barometer")
class BarometerPlugin : Plugin(), SensorEventListener {
    private var sensorManager: SensorManager? = null
    private var pressureSensor: Sensor? = null
    private var running = false
    private var intervalMs = 500L
    private var lastEmit = 0L
    private var smoothed: Float? = null     // hPa, üstel ortalama (sensör gürültüsü ~0.05 hPa)
    private var baseAlt: Float? = null      // start() anındaki irtifa → relAltM = 0

    override fun load() {
        sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        pressureSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_PRESSURE)
    }

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        call.resolve(JSObject().put("available", pressureSensor != null))
    }

    @PluginMethod
    fun start(call: PluginCall) {
        val sensor = pressureSensor
        if (sensor == null) {
            call.reject("Bu cihazda barometre yok", "UNAVAILABLE")
            return
        }
        intervalMs = call.getInt("intervalMs", 500)!!.toLong().coerceAtLeast(100L)
        if (!running) {
            smoothed = null
            baseAlt = null
            lastEmit = 0L
            // SENSOR_DELAY_UI ≈ 60 ms; 200 Hz üstü olmadığı için HIGH_SAMPLING_RATE_SENSORS gerekmez
            sensorManager?.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
            running = true
        }
        call.resolve()
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        stopSensor()
        call.resolve()
    }

    override fun handleOnDestroy() {
        stopSensor()
    }

    private fun stopSensor() {
        if (running) sensorManager?.unregisterListener(this)
        running = false
    }

    override fun onSensorChanged(event: SensorEvent) {
        if (event.sensor.type != Sensor.TYPE_PRESSURE) return
        val hPa = event.values[0]
        val p = smoothed?.let { it + 0.2f * (hPa - it) } ?: hPa
        smoothed = p
        val alt = SensorManager.getAltitude(SensorManager.PRESSURE_STANDARD_ATMOSPHERE, p)
        val base = baseAlt ?: alt.also { baseAlt = it }

        val now = SystemClock.elapsedRealtime()
        if (now - lastEmit < intervalMs) return
        lastEmit = now

        val data = JSObject()
        data.put("hPa", p.toDouble())
        data.put("relAltM", (alt - base).toDouble())
        data.put("t", System.currentTimeMillis())
        notifyListeners("pressure", data)
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
}
