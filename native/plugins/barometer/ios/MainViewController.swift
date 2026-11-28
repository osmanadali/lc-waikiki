// Reyon Bul — yerel (npm paketi olmayan) eklentileri Capacitor 6'da kaydetmek için.
// Main.storyboard → Bridge View Controller → Identity Inspector → Custom Class: MainViewController (Module: App)
import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(BarometerPlugin())
    }
}
