package com.example.buildingmeasurer

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.EditText
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.example.buildingmeasurer.adapter.ProjectAdapter
import com.example.buildingmeasurer.data.DataRepository
import com.example.buildingmeasurer.databinding.ActivityMainBinding
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var adapter: ProjectAdapter

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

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
            val result = DataRepository.loadProjects()
            result.onSuccess { projects ->
                adapter.updateProjects(projects)
                updateEmptyState()
            }.onFailure { error ->
                Toast.makeText(
                    this@MainActivity,
                    "Ошибка: ${error.message}",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private fun setupRecyclerView() {
        adapter = ProjectAdapter(
            projects = emptyList(),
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
            .setPositiveButton(R.string.create) { dialog, _ ->
                val name = editText.text.toString().trim()
                if (name.isNotEmpty()) {
                    lifecycleScope.launch {
                        val result = DataRepository.createProject(name)
                        result.onSuccess {
                            loadProjects()
                            Toast.makeText(
                                this@MainActivity,
                                "Проект создан",
                                Toast.LENGTH_SHORT
                            ).show()
                        }.onFailure { error ->
                            Toast.makeText(
                                this@MainActivity,
                                "Ошибка: ${error.message}",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                    }
                }
                dialog.dismiss()
            }
            .setNegativeButton(R.string.cancel) { dialog, _ ->
                dialog.dismiss()
            }
            .create()
            .show()
    }

    private fun showDeleteProjectDialog(projectId: Int) {
        AlertDialog.Builder(this)
            .setTitle(R.string.delete)
            .setMessage(R.string.confirm_delete)
            .setPositiveButton(R.string.delete) { dialog, _ ->
                lifecycleScope.launch {
                    val result = DataRepository.deleteProject(projectId)
                    result.onSuccess {
                        loadProjects()
                        Toast.makeText(
                            this@MainActivity,
                            "Проект удален",
                            Toast.LENGTH_SHORT
                        ).show()
                    }.onFailure { error ->
                        Toast.makeText(
                            this@MainActivity,
                            "Ошибка: ${error.message}",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
                dialog.dismiss()
            }
            .setNegativeButton(R.string.cancel) { dialog, _ ->
                dialog.dismiss()
            }
            .create()
            .show()
    }

    private fun updateEmptyState() {
        if (adapter.itemCount == 0) {
            binding.textEmptyProjects.visibility = View.VISIBLE
            binding.recyclerViewProjects.visibility = View.GONE
        } else {
            binding.textEmptyProjects.visibility = View.GONE
            binding.recyclerViewProjects.visibility = View.VISIBLE
        }
    }
}