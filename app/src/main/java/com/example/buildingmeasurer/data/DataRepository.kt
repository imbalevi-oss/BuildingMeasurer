package com.example.buildingmeasurer.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

object DataRepository {

    // Кэш проектов
    private var cachedProjects: List<ProjectDto> = emptyList()

    suspend fun loadProjects(): Result<List<ProjectDto>> {
        return withContext(Dispatchers.IO) {
            try {
                val response = ApiClient.apiService.getProjects()
                if (response.isSuccessful && response.body()?.success == true) {
                    cachedProjects = response.body()?.data ?: emptyList()
                    Result.success(cachedProjects)
                } else {
                    Result.failure(Exception(response.body()?.message ?: "Ошибка загрузки"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    suspend fun createProject(name: String): Result<ProjectDto> {
        return withContext(Dispatchers.IO) {
            try {
                val response = ApiClient.apiService.createProject(CreateProjectRequest(name))
                if (response.isSuccessful && response.body()?.success == true) {
                    Result.success(response.body()!!.data!!)
                } else {
                    Result.failure(Exception(response.body()?.message ?: "Ошибка создания"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    suspend fun deleteProject(id: Int): Result<Boolean> {
        return withContext(Dispatchers.IO) {
            try {
                val response = ApiClient.apiService.deleteProject(id)
                if (response.isSuccessful && response.body()?.success == true) {
                    Result.success(true)
                } else {
                    Result.failure(Exception(response.body()?.message ?: "Ошибка удаления"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    suspend fun addRoom(projectId: Int, name: String): Result<RoomDto> {
        return withContext(Dispatchers.IO) {
            try {
                val response = ApiClient.apiService.addRoom(projectId, CreateRoomRequest(name))
                if (response.isSuccessful && response.body()?.success == true) {
                    Result.success(response.body()!!.data!!)
                } else {
                    Result.failure(Exception(response.body()?.message ?: "Ошибка добавления помещения"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    suspend fun addMeasurement(
        roomId: Int,
        category: String,
        material: String,
        area: Double
    ): Result<MeasurementDto> {
        return withContext(Dispatchers.IO) {
            try {
                val response = ApiClient.apiService.addMeasurement(
                    roomId, category, CreateMeasurementRequest(material, area)
                )
                if (response.isSuccessful && response.body()?.success == true) {
                    Result.success(response.body()!!.data!!)
                } else {
                    Result.failure(Exception(response.body()?.message ?: "Ошибка добавления замера"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    suspend fun deleteMeasurement(
        roomId: Int,
        category: String,
        measurementId: Int
    ): Result<Boolean> {
        return withContext(Dispatchers.IO) {
            try {
                val response = ApiClient.apiService.deleteMeasurement(roomId, category, measurementId)
                if (response.isSuccessful && response.body()?.success == true) {
                    Result.success(true)
                } else {
                    Result.failure(Exception(response.body()?.message ?: "Ошибка удаления"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    fun getCachedProjects(): List<ProjectDto> = cachedProjects

    fun getCachedProject(projectId: Int): ProjectDto? {
        return cachedProjects.find { it.id == projectId }
    }
}