package com.example.buildingmeasurer.data

data class ApiResponse<T>(
    val success: Boolean,
    val data: T?,
    val message: String?
)

data class ProjectDto(
    val id: Int,
    val name: String,
    val client: String?,
    val object_address: String?,
    val contract_number: String?,
    val created_at: String?,
    val rooms: List<RoomDto>?
)
data class Ks2Response(
    val items: List<Ks2ItemDto>,
    val summary: SummaryDto
)

data class SummaryDto(
    val grandTotal: Double,
    val totalItems: Int
)

data class Ks2ItemDto(
    val id: Int,
    val projectId: Int,
    val positionNumber: String?,
    val code: String?,
    val workName: String,
    val quantity: Double,
    val unit: String,
    val coefficient: Double,
    val unitPrice: Double,
    val totalPrice: Double,
    val category: String?
)
data class RoomDto(
    val id: Int,
    val name: String,
    val projectId: Int,
    val measurements: Map<String, List<MeasurementDto>>?
)

data class MeasurementDto(
    val id: Int,
    val material: String,
    val area: Double
)

data class CreateProjectRequest(val name: String)
data class CreateRoomRequest(val name: String)
data class CreateMeasurementRequest(val material: String, val area: Double)