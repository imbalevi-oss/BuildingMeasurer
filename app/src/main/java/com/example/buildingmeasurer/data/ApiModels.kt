
package com.example.buildingmeasurer.data

import com.google.gson.annotations.SerializedName

data class ApiResponse<T>(
    val success: Boolean,
    val data: T?,
    val message: String?
)

data class ProjectDto(
    val id: Int,
    val name: String,
    val rooms: List<RoomDto>,
    val createdAt: String
)

data class RoomDto(
    val id: Int,
    val name: String,
    val projectId: Int,
    val measurements: Map<String, List<MeasurementDto>>
)

data class MeasurementDto(
    val id: Int,
    val material: String,
    val area: Double
)

data class CreateProjectRequest(val name: String)
data class CreateRoomRequest(val name: String)
data class CreateMeasurementRequest(val material: String, val area: Double)