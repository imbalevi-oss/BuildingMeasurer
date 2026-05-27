package com.measurer.backend.repository

import com.measurer.backend.models.Project
import com.measurer.backend.models.Room
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

object ProjectRepository {
    private val projects = ConcurrentHashMap<String, Project>()

    fun getAllProjects(): List<Project> = projects.values.toList()

    fun getProject(id: String): Project? = projects[id]

    fun createProject(name: String): Project {
        val id = UUID.randomUUID().toString()
        val project = Project(id = id, name = name)
        projects[id] = project
        return project
    }

    fun deleteProject(id: String): Boolean {
        return projects.remove(id) != null
    }
}