package com.example.buildingmeasurer.data

import retrofit2.Response
import retrofit2.http.*

interface ApiService {
    @GET("api/projects")
    suspend fun getProjects(): Response<ApiResponse<List<ProjectDto>>>

    @GET("api/projects/{id}")
    suspend fun getProject(@Path("id") id: Int): Response<ApiResponse<ProjectDto>>

    @POST("api/projects")
    suspend fun createProject(@Body request: CreateProjectRequest): Response<ApiResponse<ProjectDto>>

    @DELETE("api/projects/{id}")
    suspend fun deleteProject(@Path("id") id: Int): Response<ApiResponse<Any>>

    @POST("api/projects/{projectId}/rooms")
    suspend fun addRoom(
        @Path("projectId") projectId: Int,
        @Body request: CreateRoomRequest
    ): Response<ApiResponse<RoomDto>>
    @GET("api/projects/{projectId}/ks2")
    suspend fun getKs2Items(@Path("projectId") projectId: Int): Response<ApiResponse<Ks2Response>>
    @DELETE("api/rooms/{roomId}")
    suspend fun deleteRoom(@Path("roomId") roomId: Int): Response<ApiResponse<Any>>

    @POST("api/rooms/{roomId}/measurements/{category}")
    suspend fun addMeasurement(
        @Path("roomId") roomId: Int,
        @Path("category") category: String,
        @Body request: CreateMeasurementRequest
    ): Response<ApiResponse<MeasurementDto>>

    @DELETE("api/rooms/{roomId}/measurements/{category}/{measurementId}")
    suspend fun deleteMeasurement(
        @Path("roomId") roomId: Int,
        @Path("category") category: String,
        @Path("measurementId") measurementId: Int
    ): Response<ApiResponse<Any>>
}