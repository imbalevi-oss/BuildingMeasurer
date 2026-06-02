package com.example.buildingmeasurer

import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.EditText
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.example.buildingmeasurer.adapter.ProjectAdapter
import com.example.buildingmeasurer.data.ApiClient
import com.example.buildingmeasurer.data.ApiService
import com.example.buildingmeasurer.data.CreateProjectRequest
import com.example.buildingmeasurer.data.ProjectDto
import com.example.buildingmeasurer.databinding.ActivityMainBinding
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var adapter: ProjectAdapter
    private lateinit var apiService: ApiService
    private var projects = mutableListOf<ProjectDto>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        apiService = ApiClient.apiService

        setupRecyclerView()
        setupFab()
        loadProjects()
    }

    override fun onResume() {
        super.onResume()
        loadProjects()
    }

    private fun loadProjects() {
        lifecycleScope.launch {
            try {
                Log.d("MainActivity", "Загрузка проектов...")
                val response = apiService.getProjects()
                Log.d("MainActivity", "Response code: ${response.code()}")
                
                if (response.isSuccessful && response.body()?.success == true) {
                    projects.clear()
                    val data = response.body()?.data
                    if (data != null) {
                        projects.addAll(data)
                    }
                    Log.d("MainActivity", "Загружено проектов: ${projects.size}")
                    adapter.updateProjects(projects)
                    updateEmptyState()
                } else {
                    val errorMsg = response.body()?.message ?: "Ошибка загрузки"
                    Log.e("MainActivity", "Ошибка: $errorMsg")
                    Toast.makeText(this@MainActivity, "Ошибка: $errorMsg", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Log.e("MainActivity", "Исключение: ${e.message}", e)
                Toast.makeText(this@MainActivity, "Ошибка подключения: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun setupRecyclerView() {
        adapter = ProjectAdapter(
            projects = projects,
            onProjectClick = { projectId ->
                val intent = Intent(this, RoomsActivity::class.java)
                intent.putExtra("project_id", projectId)
                startActivity(intent)
            },
            onProjectLongClick = { projectId ->
                showDeleteProjectDialog(projectId)
            }
        )

        binding.recyclerViewProjects.layoutManager = LinearLayoutManager(this)
        binding.recyclerViewProjects.adapter = adapter
    }

    private fun setupFab() {
        binding.fabAddProject.setOnClickListener {
            showAddProjectDialog()
        }
    }

    private fun showAddProjectDialog() {
        val dialogView = layoutInflater.inflate(R.layout.dialog_add_item, null)
        val editText = dialogView.findViewById<EditText>(R.id.editTextName)
        editText.hint = getString(R.string.project_name_hint)

        AlertDialog.Builder(this)
            .setTitle(R.string.add_project)
            .setView(dialogView)
            .setPositiveButton(R.string.create) { _, _ ->
                val name = editText.text.toString().trim()
                if (name.isNotEmpty()) {
                    lifecycleScope.launch {
                        try {
                            val response = apiService.createProject(CreateProjectRequest(name))
                            if (response.isSuccessful && response.body()?.success == true) {
                                loadProjects()
                                Toast.makeText(this@MainActivity, "Проект создан", Toast.LENGTH_SHORT).show()
                            } else {
                                Toast.makeText(this@MainActivity, "Ошибка создания", Toast.LENGTH_SHORT).show()
                            }
                        } catch (e: Exception) {
                            Toast.makeText(this@MainActivity, "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .create()
            .show()
    }

    private fun showDeleteProjectDialog(projectId: Int) {
        AlertDialog.Builder(this)
            .setTitle(R.string.delete)
            .setMessage(R.string.confirm_delete)
            .setPositiveButton(R.string.delete) { _, _ ->
                lifecycleScope.launch {
                    try {
                        val response = apiService.deleteProject(projectId)
                        if (response.isSuccessful && response.body()?.success == true) {
                            loadProjects()
                            Toast.makeText(this@MainActivity, "Проект удален", Toast.LENGTH_SHORT).show()
                        } else {
                            Toast.makeText(this@MainActivity, "Ошибка удаления", Toast.LENGTH_SHORT).show()
                        }
                    } catch (e: Exception) {
                        Toast.makeText(this@MainActivity, "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .create()
            .show()
    }

    private fun updateEmptyState() {
        if (projects.isEmpty()) {
            binding.textEmptyProjects.visibility = View.VISIBLE
            binding.recyclerViewProjects.visibility = View.GONE
        } else {
            binding.textEmptyProjects.visibility = View.GONE
            binding.recyclerViewProjects.visibility = View.VISIBLE
        }
    }
}