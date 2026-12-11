package com.afterschoolpogs.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import com.afterschoolpogs.app.ui.GameViewModel
import com.afterschoolpogs.app.ui.PogsApp
import com.afterschoolpogs.app.ui.theme.Paper
import com.afterschoolpogs.app.ui.theme.PogsTheme

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            PogsTheme {
                val vm: GameViewModel = viewModel()
                PogsApp(vm, Modifier.fillMaxSize().background(Paper.base))
            }
        }
    }
}
