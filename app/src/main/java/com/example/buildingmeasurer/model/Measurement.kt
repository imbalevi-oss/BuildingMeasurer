package com.example.buildingmeasurer.model

import java.io.Serializable

data class Measurement(
    val material: String,
    val area: Double
) : Serializable