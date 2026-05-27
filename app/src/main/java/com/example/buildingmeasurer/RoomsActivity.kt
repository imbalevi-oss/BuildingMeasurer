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
import com.example.buildingmeasurer.adapter.RoomAdapter
import com.example.buildingmeasurer.data.DataRepository
import com.example.buildingmeasurer.databinding.ActivityRoomsBinding
import kotlinx.coroutines.launch

class RoomsActivity : AppCompatActivity() {

    private lateinit var binding: ActivityRoomsBinding
    private lateinit var adapter: RoomAdapter
    private var projectId: Int = -1
    private var projectName: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityRoomsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        projectId = intent.getIntExtra("project_id", -1)

        if (savedInstanceState != null) {
            projectId = savedInstanceState.getInt("project_id", projectId)
        }

        if (projectId == -1) {
            finish()
            return
        }

        setupToolbar()
        setupRecyclerView()
        setupFab()
        loadProjectDetails()
    }

    override fun onResume() {
        super.onResume()
        loadProjectDetails()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putInt("project_id", projectId)
    }

    private fun setupToolbar() {
        binding.toolbar.title = projectName
        binding.toolbar.setNavigationOnClickListener {
            finish()
        }
    }

    private fun setupRecyclerView() {
        adapter = RoomAdapter(
            rooms = emptyList(),
            onRoomClick = { roomId ->
                val intent = Intent(this, MeasurementsActivity::class.java)
                intent.putExtra("project_id", projectId)
                intent.putExtra("room_id", roomId)
                startActivity(intent)
            },
            onRoomLongClick = { roomId ->
                showDeleteRoomDialog(roomId)
            }
        )

        binding.recyclerViewRooms.layoutManager = LinearLayoutManager(this)
        binding.recyclerViewRooms.adapter = adapter
    }

    private fun setupFab() {
        binding.fabAddRoom.setOnClickListener {
            showAddRoomDialog()
        }
    }

    private fun loadProjectDetails() {
        lifecycleScope.launch {
            val result = DataRepository.loadProjects()
            result.onSuccess { projects ->
                val project = projects.find { it.id == projectId }
                if (project != null) {
                    projectName = project.name
                    binding.toolbar.title = project.name
                    adapter.updateRooms(project.rooms)
                    updateEmptyState()
                }
            }.onFailure { error ->
                Toast.makeText(
                    this@RoomsActivity,
                    "Ошибка загрузки: ${error.message}",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private fun showAddRoomDialog() {
        val dialogView = layoutInflater.inflate(R.layout.dialog_add_item, null)
        val editText = dialogView.findViewById<EditText>(R.id.editTextName)
        editText.hint = getString(R.string.room_name_hint)

        AlertDialog.Builder(this)
            .setTitle(R.string.add_room)
            .setView(dialogView)
            .setPositiveButton(R.string.create) { dialog, _ ->
                val name = editText.text.toString().trim()
                if (name.isNotEmpty()) {
                    lifecycleScope.launch {
                        val result = DataRepository.addRoom(projectId, name)
                        result.onSuccess {
                            loadProjectDetails()
                            Toast.makeText(
                                this@RoomsActivity,
                                "Помещение добавлено",
                                Toast.LENGTH_SHORT
                            ).show()
                        }.onFailure { error ->
                            Toast.makeText(
                                this@RoomsActivity,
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

    private fun showDeleteRoomDialog(roomId: Int) {
        AlertDialog.Builder(this)
            .setTitle(R.string.delete)
            .setMessage("Удалить это помещение?")
            .setPositiveButton(R.string.delete) { dialog, _ ->
                // Удаление через API (нужно добавить endpoint на бэкенде)
                // Пока просто обновляем список
                Toast.makeText(
                    this@RoomsActivity,
                    "Функция удаления помещения будет добавлена позже",
                    Toast.LENGTH_SHORT
                ).show()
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
            binding.textEmptyRooms.visibility = View.VISIBLE
            binding.recyclerViewRooms.visibility = View.GONE
        } else {
            binding.textEmptyRooms.visibility = View.GONE
            binding.recyclerViewRooms.visibility = View.VISIBLE
        }
    }
}