package com.example.buildingmeasurer.model

import java.io.Serializable

data class Project(
    val name: String,
    val rooms: MutableList<Room> = mutableListOf()
) : Serializable