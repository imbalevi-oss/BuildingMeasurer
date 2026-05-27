package com.measurer.backend.models

import kotlinx.serialization.Serializable

@Serializable
data class Measurement(
    val material: String,
    val area: Double
)

@Serializable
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
)

@Serializable
data class Project(
    val id: String,
    val name: String,
    val rooms: MutableList<Room> = mutableListOf()
)

@Serializable
data class CreateProjectRequest(
    val name: String
)

@Serializable
data class ApiResponse<T>(
    val success: Boolean,
    val data: T? = null,
    val message: String? = null
)