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
import com.example.buildingmeasurer.adapter.RoomAdapter
import com.example.buildingmeasurer.data.ApiClient
import com.example.buildingmeasurer.data.ApiService
import com.example.buildingmeasurer.data.CreateRoomRequest
import com.example.buildingmeasurer.data.RoomDto
import com.example.buildingmeasurer.databinding.ActivityRoomsBinding
import kotlinx.coroutines.launch

class RoomsActivity : AppCompatActivity() {

    private lateinit var binding: ActivityRoomsBinding
    private lateinit var adapter: RoomAdapter
    private lateinit var apiService: ApiService
    private var projectId: Int = -1
    private var projectName: String = ""
    private var rooms = mutableListOf<RoomDto>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityRoomsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        apiService = ApiClient.apiService
        projectId = intent.getIntExtra("project_id", -1)

        if (projectId == -1) {
            Toast.makeText(this, "Ошибка: проект не найден", Toast.LENGTH_SHORT).show()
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

    private fun setupToolbar() {
        binding.toolbar.setNavigationOnClickListener {
            finish()
        }
    }

    private fun setupRecyclerView() {
        adapter = RoomAdapter(
            rooms = rooms,
            onRoomClick = { roomId, roomName ->
                // Переход к списку шифров для выбранного помещения
                val intent = Intent(this, CodesActivity::class.java)
                intent.putExtra("project_id", projectId)
                intent.putExtra("room_id", roomId)
                intent.putExtra("room_name", roomName)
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
            try {
                Log.d("RoomsActivity", "Загрузка проекта ID: $projectId")
                val response = apiService.getProject(projectId)
                Log.d("RoomsActivity", "Response code: ${response.code()}")

                if (response.isSuccessful && response.body()?.success == true) {
                    val project = response.body()?.data
                    if (project != null) {
                        projectName = project.name
                        binding.toolbar.title = projectName

                        rooms.clear()
                        val projectRooms = project.rooms
                        if (projectRooms != null) {
                            rooms.addAll(projectRooms)
                        }
                        Log.d("RoomsActivity", "Загружено помещений: ${rooms.size}")
                        adapter.updateRooms(rooms)
                        updateEmptyState()
                    } else {
                        Log.e("RoomsActivity", "Project is null")
                        Toast.makeText(this@RoomsActivity, "Проект не найден", Toast.LENGTH_SHORT).show()
                    }
                } else {
                    val errorMsg = response.body()?.message ?: "Ошибка загрузки"
                    Log.e("RoomsActivity", "Ошибка: $errorMsg")
                    Toast.makeText(this@RoomsActivity, "Ошибка: $errorMsg", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Log.e("RoomsActivity", "Исключение: ${e.message}", e)
                Toast.makeText(this@RoomsActivity, "Ошибка: ${e.message}", Toast.LENGTH_LONG).show()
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
            .setPositiveButton(R.string.create) { _, _ ->
                val name = editText.text.toString().trim()
                if (name.isNotEmpty()) {
                    addRoom(name)
                } else {
                    Toast.makeText(this, "Введите название помещения", Toast.LENGTH_SHORT).show()
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .create()
            .show()
    }

    private fun addRoom(name: String) {
        lifecycleScope.launch {
            try {
                Log.d("RoomsActivity", "Добавление помещения: name=$name, projectId=$projectId")
                val response = apiService.addRoom(projectId, CreateRoomRequest(name))
                Log.d("RoomsActivity", "Response code: ${response.code()}")

                if (response.isSuccessful && response.body()?.success == true) {
                    Toast.makeText(this@RoomsActivity, "Помещение добавлено", Toast.LENGTH_SHORT).show()
                    loadProjectDetails()
                } else {
                    val errorMsg = response.body()?.message ?: "Ошибка добавления помещения"
                    Log.e("RoomsActivity", "Ошибка: $errorMsg")
                    Toast.makeText(this@RoomsActivity, errorMsg, Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Log.e("RoomsActivity", "Исключение: ${e.message}", e)
                Toast.makeText(this@RoomsActivity, "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun showDeleteRoomDialog(roomId: Int) {
        AlertDialog.Builder(this)
            .setTitle(R.string.delete)
            .setMessage("Удалить это помещение? Все замеры будут потеряны!")
            .setPositiveButton(R.string.delete) { _, _ ->
                lifecycleScope.launch {
                    try {
                        val response = apiService.deleteRoom(roomId)
                        if (response.isSuccessful && response.body()?.success == true) {
                            Toast.makeText(this@RoomsActivity, "Помещение удалено", Toast.LENGTH_SHORT).show()
                            loadProjectDetails()
                        } else {
                            Toast.makeText(this@RoomsActivity, "Ошибка удаления", Toast.LENGTH_SHORT).show()
                        }
                    } catch (e: Exception) {
                        Toast.makeText(this@RoomsActivity, "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .setNegativeButton(R.string.cancel, null)
            .create()
            .show()
    }

    private fun updateEmptyState() {
        if (rooms.isEmpty()) {
            binding.textEmptyRooms.visibility = View.VISIBLE
            binding.recyclerViewRooms.visibility = View.GONE
        } else {
            binding.textEmptyRooms.visibility = View.GONE
            binding.recyclerViewRooms.visibility = View.VISIBLE
        }
    }
}