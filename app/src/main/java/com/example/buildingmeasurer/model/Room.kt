package com.example.buildingmeasurer.model

import java.io.Serializable

data class Room(
    val name: String,
    val measurements: MutableMap<String, MutableList<Measurement>> = mutableMapOf(
        "Пол" to mutableListOf(),
        "Потолок" to mutableListOf(),
        "Стены" to mutableListOf(),
        "Окна" to mutableListOf(),
        "Двери" to mutableListOf(),
        "Кабель" to mutableListOf(),
        "Канал" to mutableListOf()
    )
) : Serializable {

    fun getTotalArea(): Double {
        return measurements.values.flatten().sumOf { it.area }
    }

    companion object {
        val CATEGORIES = listOf("Пол", "Потолок", "Стены", "Окна", "Двери", "Кабель", "Канал")
    }
}