package com.example.buildingmeasurer.util

import java.text.DecimalFormat

fun Double.format(decimals: Int): String {
    val df = DecimalFormat("#.##")
    df.maximumFractionDigits = decimals
    df.minimumFractionDigits = 0
    return df.format(this)
}